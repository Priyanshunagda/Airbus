"""SkyBook Pro — FastAPI application entry point."""
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import random
import logging
import secrets
from datetime import datetime, timezone, timedelta
from typing import Optional, List

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient

from models import (
    RegisterRequest, LoginRequest, ForgotPasswordRequest, VerifyOtpRequest,
    UserResponse, SearchFlightsRequest, PriceQuoteRequest,
)
from auth_utils import (
    hash_password, verify_password,
    create_access_token, create_refresh_token, decode_token, extract_token,
    ACCESS_TOKEN_MINUTES, REFRESH_TOKEN_DAYS,
)
from discount_engine import compute_price_breakdown
from seed_data import seed_all
from booking_routes import create_booking_router, create_admin_router
from support_routes import create_extra_routes

# ----------------- Setup -----------------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

app = FastAPI(title="SkyBook Pro API", version="1.0.0")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("skybook")


# ----------------- Auth Dependencies -----------------
async def get_current_user(request: Request) -> dict:
    token = extract_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid or expired token")

    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def require_roles(*roles: str):
    async def dep(request: Request) -> dict:
        user = await get_current_user(request)
        if user.get("role") not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return dep


def _set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    # samesite=none requires secure=true; browsers block on http. Fallback to lax for dev cross-origin over https/tunnels handled by frontend using bearer too.
    response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none", max_age=ACCESS_TOKEN_MINUTES * 60, path="/")
    response.set_cookie("refresh_token", refresh, httponly=True, secure=True, samesite="none", max_age=REFRESH_TOKEN_DAYS * 86400, path="/")


def _user_public(user: dict) -> dict:
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
        "wallet_balance": user.get("wallet_balance", 0),
        "created_at": user.get("created_at", ""),
    }


# ----------------- Auth Endpoints -----------------
@api_router.post("/auth/register")
async def register(payload: RegisterRequest, response: Response):
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    role = payload.role or "customer"
    # For safety: prevent public admin registration; allow airline_manager/support/customer.
    if role == "admin":
        role = "customer"

    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "name": payload.name.strip(),
        "email": email,
        "password_hash": hash_password(payload.password),
        "role": role,
        "wallet_balance": 500.0,  # welcome wallet credit
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)

    access = create_access_token(user_id, email, role)
    refresh = create_refresh_token(user_id)
    _set_auth_cookies(response, access, refresh)

    return {"user": _user_public(doc), "access_token": access, "refresh_token": refresh}


@api_router.post("/auth/login")
async def login(payload: LoginRequest, response: Response, request: Request):
    email = payload.email.lower().strip()

    # brute force check
    ip = request.client.host if request.client else "unknown"
    ident = f"{ip}:{email}"
    attempt = await db.login_attempts.find_one({"identifier": ident})
    if attempt and attempt.get("locked_until"):
        locked_until = datetime.fromisoformat(attempt["locked_until"])
        if locked_until > datetime.now(timezone.utc):
            raise HTTPException(status_code=429, detail="Too many attempts. Try again later.")

    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        # increment attempts
        count = (attempt or {}).get("count", 0) + 1
        update = {"identifier": ident, "count": count, "updated_at": datetime.now(timezone.utc).isoformat()}
        if count >= 5:
            update["locked_until"] = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
        await db.login_attempts.update_one({"identifier": ident}, {"$set": update}, upsert=True)
        raise HTTPException(status_code=401, detail="Invalid email or password")

    await db.login_attempts.delete_one({"identifier": ident})

    access = create_access_token(user["id"], user["email"], user["role"])
    refresh = create_refresh_token(user["id"])
    _set_auth_cookies(response, access, refresh)
    return {"user": _user_public(user), "access_token": access, "refresh_token": refresh}


@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"success": True}


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return _user_public(user)


@api_router.post("/auth/refresh")
async def refresh_token(request: Request, response: Response):
    token = request.cookies.get("refresh_token")
    if not token:
        # fallback to header
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Missing refresh token")
    try:
        payload = decode_token(token)
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid token type")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    access = create_access_token(user["id"], user["email"], user["role"])
    response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none", max_age=ACCESS_TOKEN_MINUTES * 60, path="/")
    return {"access_token": access, "user": _user_public(user)}


@api_router.post("/auth/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest):
    """Generates a 6-digit OTP. In dev, returns it in the response (mock email)."""
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    # Do not reveal existence, but for dev return OTP if user exists.
    if not user:
        return {"success": True, "message": "If this account exists, an OTP has been sent.", "otp": None}

    otp = f"{random.randint(100000, 999999)}"
    expires = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
    await db.password_reset_otps.update_one(
        {"email": email},
        {"$set": {"email": email, "otp": otp, "expires_at": expires, "used": False}},
        upsert=True,
    )
    logger.info(f"[MOCK EMAIL] OTP for {email}: {otp}")
    return {"success": True, "message": "OTP sent (mock)", "otp": otp}


@api_router.post("/auth/verify-otp")
async def verify_otp(payload: VerifyOtpRequest):
    email = payload.email.lower().strip()
    record = await db.password_reset_otps.find_one({"email": email})
    if not record or record.get("used"):
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    if record["otp"] != payload.otp:
        raise HTTPException(status_code=400, detail="Invalid OTP")
    if datetime.fromisoformat(record["expires_at"]) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="OTP expired")

    await db.users.update_one({"email": email}, {"$set": {"password_hash": hash_password(payload.new_password)}})
    await db.password_reset_otps.update_one({"email": email}, {"$set": {"used": True}})
    return {"success": True, "message": "Password reset successful"}


# ----------------- Airports / Airlines -----------------
@api_router.get("/airports")
async def list_airports(q: Optional[str] = None, limit: int = 40):
    query: dict = {}
    if q:
        query = {"$or": [
            {"code": {"$regex": f"^{q}", "$options": "i"}},
            {"city": {"$regex": q, "$options": "i"}},
            {"name": {"$regex": q, "$options": "i"}},
        ]}
    items = await db.airports.find(query, {"_id": 0}).limit(limit).to_list(limit)
    return items


@api_router.get("/airlines")
async def list_airlines():
    items = await db.airlines.find({}, {"_id": 0}).to_list(200)
    return items


@api_router.get("/coupons")
async def list_coupons():
    items = await db.coupons.find({"active": True}, {"_id": 0}).to_list(100)
    return items


# ----------------- Flight Search -----------------
def _time_bucket(hour: int) -> str:
    if 0 <= hour < 6:
        return "early_morning"
    if 6 <= hour < 12:
        return "morning"
    if 12 <= hour < 17:
        return "afternoon"
    if 17 <= hour < 21:
        return "evening"
    return "night"


@api_router.post("/flights/search")
async def search_flights(payload: SearchFlightsRequest):
    src = payload.source.upper().strip()
    dst = payload.destination.upper().strip()
    if src == dst:
        raise HTTPException(status_code=400, detail="Source and destination must differ")

    try:
        day_start = datetime.fromisoformat(payload.departure_date).replace(tzinfo=timezone.utc)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid departure_date; expected YYYY-MM-DD")
    day_end = day_start + timedelta(days=1)

    query: dict = {
        "source_code": src,
        "destination_code": dst,
        "cabin_class": payload.cabin_class,
        "departure_time": {"$gte": day_start.isoformat(), "$lt": day_end.isoformat()},
    }
    if payload.stops is not None:
        query["stops"] = payload.stops
    if payload.refundable is not None:
        query["refundable"] = payload.refundable
    if payload.airlines:
        query["airline_code"] = {"$in": payload.airlines}

    flights = await db.flights.find(query, {"_id": 0}).to_list(500)

    # Post-filter: price and time bucket
    def _matches(f: dict) -> bool:
        if payload.min_price is not None and f["base_fare"] < payload.min_price:
            return False
        if payload.max_price is not None and f["base_fare"] > payload.max_price:
            return False
        if payload.departure_time_bucket:
            hour = datetime.fromisoformat(f["departure_time"]).hour
            if _time_bucket(hour) != payload.departure_time_bucket:
                return False
        return True

    flights = [f for f in flights if _matches(f)]

    # Attach quick preview price for display
    for f in flights:
        breakdown = compute_price_breakdown(f, payload.adults, payload.children, payload.infants)
        f["price_preview"] = {
            "original_price": breakdown["original_price"],
            "final_price": breakdown["final_price"],
            "total_savings": breakdown["total_savings"],
            "auto_discounts": breakdown["auto_discounts"],
        }

    # Sort
    if payload.sort_by == "cheapest":
        flights.sort(key=lambda x: x["price_preview"]["final_price"])
    elif payload.sort_by == "fastest":
        flights.sort(key=lambda x: x["duration_minutes"])
    elif payload.sort_by == "earliest":
        flights.sort(key=lambda x: x["departure_time"])
    else:  # recommended: blended score (low price + short duration + high rating)
        if flights:
            max_price = max(f["price_preview"]["final_price"] for f in flights) or 1
            max_dur = max(f["duration_minutes"] for f in flights) or 1
            for f in flights:
                score = (
                    0.5 * (f["price_preview"]["final_price"] / max_price)
                    + 0.3 * (f["duration_minutes"] / max_dur)
                    - 0.2 * (f["airline_rating"] / 5)
                )
                f["_score"] = score
            flights.sort(key=lambda x: x["_score"])
            for f in flights:
                f.pop("_score", None)

    # Compute smart badges
    if flights:
        cheapest_id = min(flights, key=lambda x: x["price_preview"]["final_price"])["id"]
        fastest_id = min(flights, key=lambda x: x["duration_minutes"])["id"]
        highest_rated_id = max(flights, key=lambda x: x["airline_rating"])["id"]
        for f in flights:
            badges = []
            if f["id"] == cheapest_id:
                badges.append("Cheapest")
            if f["id"] == fastest_id:
                badges.append("Fastest")
            if f["id"] == highest_rated_id:
                badges.append("Best Rated")
            if "recommended" in f.get("tags", []):
                badges.append("Recommended")
            if "limited_seats" in f.get("tags", []) or f["available_seats"] <= 5:
                badges.append(f"Only {f['available_seats']} Left")
            if "flash_sale" in f.get("tags", []):
                badges.append("Flash Sale")
            if "weekend_sale" in f.get("tags", []):
                badges.append("Weekend Deal")
            f["badges"] = badges

    return {"count": len(flights), "flights": flights}


@api_router.get("/flights/{flight_id}")
async def get_flight(flight_id: str):
    f = await db.flights.find_one({"id": flight_id}, {"_id": 0})
    if not f:
        raise HTTPException(status_code=404, detail="Flight not found")
    return f


@api_router.post("/flights/price-quote")
async def price_quote(payload: PriceQuoteRequest, request: Request):
    flight = await db.flights.find_one({"id": payload.flight_id}, {"_id": 0})
    if not flight:
        raise HTTPException(status_code=404, detail="Flight not found")

    coupon = None
    coupon_error = None
    if payload.coupon_code:
        coupon = await db.coupons.find_one(
            {"code": payload.coupon_code.upper(), "active": True}, {"_id": 0}
        )
        if not coupon:
            coupon_error = "Invalid or inactive coupon"

    # Wallet: try to get from auth if provided
    wallet = 0.0
    if payload.use_wallet:
        token = extract_token(request)
        if token:
            try:
                pl = decode_token(token)
                u = await db.users.find_one({"id": pl["sub"]}, {"_id": 0})
                if u:
                    wallet = float(u.get("wallet_balance", 0))
            except Exception:
                pass

    breakdown = compute_price_breakdown(
        flight,
        payload.adults,
        payload.children,
        payload.infants,
        coupon=coupon,
        wallet_balance=wallet,
        use_wallet=payload.use_wallet,
    )
    return {"flight_id": flight["id"], "breakdown": breakdown, "coupon_error": coupon_error}


# ----------------- Admin Analytics -----------------
@api_router.get("/admin/analytics")
async def admin_analytics(user: dict = Depends(require_roles("admin", "airline_manager"))):
    total_flights = await db.flights.count_documents({})
    total_users = await db.users.count_documents({})
    total_airports = await db.airports.count_documents({})
    total_airlines = await db.airlines.count_documents({})
    total_coupons = await db.coupons.count_documents({"active": True})

    # Top routes (approx from flight collection since no real bookings yet)
    pipeline = [
        {"$group": {"_id": {"src": "$source_code", "dst": "$destination_code"}, "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 6},
    ]
    top_routes = []
    async for doc in db.flights.aggregate(pipeline):
        top_routes.append({
            "source": doc["_id"]["src"],
            "destination": doc["_id"]["dst"],
            "flights": doc["count"],
        })

    # Top airlines by flight count
    pipeline2 = [
        {"$group": {"_id": "$airline_name", "count": {"$sum": 1}, "avg_price": {"$avg": "$base_fare"}}},
        {"$sort": {"count": -1}},
        {"$limit": 6},
    ]
    top_airlines = []
    async for doc in db.flights.aggregate(pipeline2):
        top_airlines.append({
            "airline": doc["_id"],
            "flights": doc["count"],
            "avg_base_fare": round(doc["avg_price"], 2),
        })

    # Fake revenue graph seed (deterministic per day)
    today = datetime.now(timezone.utc).date()
    rng = random.Random(42)
    sales_graph = []
    for i in range(13, -1, -1):
        d = today - timedelta(days=i)
        sales_graph.append({
            "date": d.isoformat(),
            "revenue": rng.randint(80000, 240000),
            "bookings": rng.randint(80, 320),
            "refunds": rng.randint(3, 25),
        })

    return {
        "kpis": {
            "total_flights": total_flights,
            "total_users": total_users,
            "total_airports": total_airports,
            "total_airlines": total_airlines,
            "active_coupons": total_coupons,
            "today_revenue": sales_graph[-1]["revenue"],
            "today_bookings": sales_graph[-1]["bookings"],
            "today_refunds": sales_graph[-1]["refunds"],
        },
        "top_routes": top_routes,
        "top_airlines": top_airlines,
        "sales_graph": sales_graph,
    }


@api_router.get("/admin/users")
async def admin_users(user: dict = Depends(require_roles("admin"))):
    items = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)
    return items


@api_router.get("/")
async def root():
    return {"service": "SkyBook Pro", "status": "ok", "version": "1.0.0"}


# Register router
app.include_router(api_router)

# Register booking + admin CRUD routers (defined in booking_routes.py)
app.include_router(create_booking_router(db, get_current_user, require_roles))
app.include_router(create_admin_router(db, require_roles))
app.include_router(create_extra_routes(db, get_current_user, require_roles))

# CORS — permissive for dev; production would use explicit origins.
_cors = os.environ.get("CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=_cors if _cors != ["*"] else ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ----------------- Startup -----------------
@app.on_event("startup")
async def on_startup():
    # Indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.airports.create_index("code", unique=True)
    await db.airlines.create_index("code", unique=True)
    await db.flights.create_index([("source_code", 1), ("destination_code", 1), ("departure_time", 1)])
    await db.flights.create_index("id", unique=True)
    await db.coupons.create_index("code", unique=True)
    await db.login_attempts.create_index("identifier")
    await db.password_reset_otps.create_index("email")
    # TTL index for seat locks: MongoDB auto-purges after expiry (backup to app-side cleanup)
    try:
        await db.seat_locks.create_index("expires_at_dt", expireAfterSeconds=0)
    except Exception:
        pass
    await db.seat_locks.create_index([("flight_id", 1), ("seat", 1)])
    await db.refund_requests.create_index("booking_id")
    await db.refund_requests.create_index("status")
    await db.support_messages.create_index([("booking_id", 1), ("created_at", 1)])

    # Seed data
    result = await seed_all(db)
    logger.info(f"Seed result: {result}")

    # Seed admin
    admin_email = os.environ["ADMIN_EMAIL"].lower()
    admin_password = os.environ["ADMIN_PASSWORD"]
    existing_admin = await db.users.find_one({"email": admin_email})
    if not existing_admin:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "name": "SkyBook Admin",
            "email": admin_email,
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "wallet_balance": 0.0,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin user: {admin_email}")
    elif not verify_password(admin_password, existing_admin["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password)}},
        )
        logger.info("Admin password refreshed from env")

    # Seed a demo customer for easy testing
    demo_email = "customer@skybookpro.com"
    if not await db.users.find_one({"email": demo_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "name": "Demo Customer",
            "email": demo_email,
            "password_hash": hash_password("Customer@123"),
            "role": "customer",
            "wallet_balance": 1500.0,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded demo customer: {demo_email}")

    # Seed a demo support executive
    support_email = "support@skybookpro.com"
    if not await db.users.find_one({"email": support_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "name": "Priya Support",
            "email": support_email,
            "password_hash": hash_password("Support@123"),
            "role": "support",
            "wallet_balance": 0.0,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded support user: {support_email}")


@app.on_event("shutdown")
async def on_shutdown():
    client.close()
