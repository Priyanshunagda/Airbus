"""Booking and payment routes for SkyBook Pro."""
import os
import re
import uuid
import random
import string
import logging
from datetime import datetime, timezone
from typing import Optional, List, Literal

from fastapi import APIRouter, HTTPException, Request, Response, Depends, Query
from fastapi.responses import Response as FastResponse
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorDatabase

from discount_engine import compute_price_breakdown
from pdf_ticket import generate_ticket_pdf
from models import AirportPhoto

logger = logging.getLogger("skybook.booking")

# Lazy-import stripe lib
def _get_stripe_checkout(host_url: str):
    from emergentintegrations.payments.stripe.checkout import StripeCheckout
    return StripeCheckout(
        api_key=os.environ["STRIPE_API_KEY"],
        webhook_url=f"{host_url.rstrip('/')}/api/webhook/stripe",
    )


# ----------------- Models -----------------
class PassengerIn(BaseModel):
    first_name: str = Field(min_length=1)
    last_name: str = Field(min_length=1)
    type: Literal["adult", "child", "infant"] = "adult"
    dob: Optional[str] = None
    gender: Optional[Literal["M", "F", "O"]] = None
    seat: Optional[str] = None
    meal: Optional[str] = None
    extra_baggage_kg: int = 0


class CreateBookingRequest(BaseModel):
    flight_id: str
    return_flight_id: Optional[str] = None
    passengers: List[PassengerIn]
    contact_email: str
    contact_phone: Optional[str] = None
    coupon_code: Optional[str] = None
    use_wallet: bool = False


class CreateCheckoutRequest(BaseModel):
    booking_id: str
    origin_url: str


# ----------------- Router factory -----------------
def create_booking_router(db: AsyncIOMotorDatabase, get_current_user, require_roles):
    router = APIRouter(prefix="/api")

    def _pnr() -> str:
        return "".join(random.choices(string.ascii_uppercase + string.digits, k=6))

    async def _get_flight(flight_id: str) -> dict:
        f = await db.flights.find_one({"id": flight_id, "active": {"$ne": False}}, {"_id": 0})
        if not f:
            raise HTTPException(status_code=404, detail=f"Flight not found: {flight_id}")
        return f

    async def _compute_full_breakdown(flight, payload: CreateBookingRequest, user: dict):
        adults = sum(1 for p in payload.passengers if p.type == "adult")
        children = sum(1 for p in payload.passengers if p.type == "child")
        infants = sum(1 for p in payload.passengers if p.type == "infant")

        coupon = None
        if payload.coupon_code:
            coupon = await db.coupons.find_one(
                {"code": payload.coupon_code.upper(), "active": True}, {"_id": 0}
            )

        wallet_balance = float(user.get("wallet_balance", 0)) if payload.use_wallet else 0.0
        breakdown = compute_price_breakdown(
            flight, adults, children, infants,
            coupon=coupon,
            wallet_balance=wallet_balance,
            use_wallet=payload.use_wallet,
        )
        return breakdown

    # ---------- Create booking (pending) ----------
    @router.post("/bookings")
    async def create_booking(payload: CreateBookingRequest, user: dict = Depends(get_current_user)):
        outbound = await _get_flight(payload.flight_id)
        ret = None
        if payload.return_flight_id:
            ret = await _get_flight(payload.return_flight_id)

        adults = sum(1 for p in payload.passengers if p.type == "adult")
        if adults < 1:
            raise HTTPException(400, "At least one adult passenger required")

        outbound_bd = await _compute_full_breakdown(outbound, payload, user)
        return_bd = None
        combined_final = outbound_bd["final_price"]
        combined_savings = outbound_bd["total_savings"]
        combined_original = outbound_bd["original_price"]
        if ret:
            return_bd = await _compute_full_breakdown(ret, payload, user)
            combined_final += return_bd["final_price"]
            combined_savings += return_bd["total_savings"]
            combined_original += return_bd["original_price"]

        booking_id = str(uuid.uuid4())
        booking = {
            "id": booking_id,
            "user_id": user["id"],
            "pnr": _pnr(),
            "flight_id": outbound["id"],
            "return_flight_id": ret["id"] if ret else None,
            "passengers": [p.model_dump() for p in payload.passengers],
            "contact_email": payload.contact_email,
            "contact_phone": payload.contact_phone,
            "coupon_code": payload.coupon_code,
            "use_wallet": payload.use_wallet,
            "outbound_breakdown": outbound_bd,
            "return_breakdown": return_bd,
            "price_breakdown": {
                **outbound_bd,
                "final_price": combined_final,
                "total_savings": combined_savings,
                "original_price": combined_original,
            },
            "status": "pending_payment",
            "payment_status": "unpaid",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.bookings.insert_one(booking)
        booking.pop("_id", None)
        return booking

    # ---------- Create Stripe checkout ----------
    @router.post("/payments/checkout")
    async def create_checkout(payload: CreateCheckoutRequest, request: Request, user: dict = Depends(get_current_user)):
        booking = await db.bookings.find_one({"id": payload.booking_id, "user_id": user["id"]}, {"_id": 0})
        if not booking:
            raise HTTPException(404, "Booking not found")
        if booking.get("payment_status") == "paid":
            raise HTTPException(400, "Booking already paid")

        amount = float(booking["price_breakdown"]["final_price"])
        if amount <= 0:
            # zero-amount booking (wallet covered fully) → mark paid instantly
            await _finalize_paid_booking(booking["id"], stripe_session_id=None, stripe_payment_intent=None)
            return {"checkout_url": f"{payload.origin_url}/payment/success?session_id=wallet_only&booking_id={booking['id']}", "session_id": "wallet_only"}

        # Convert INR to USD (approx) for Stripe test — actual airlines would use INR w/ configured account
        # Since Stripe test key from Emergent supports USD easily, we'll price in USD (₹ / 83).
        amount_usd = round(amount / 83.0, 2)

        from emergentintegrations.payments.stripe.checkout import CheckoutSessionRequest
        host_url = str(request.base_url)
        checkout = _get_stripe_checkout(host_url)

        req = CheckoutSessionRequest(
            amount=amount_usd,
            currency="usd",
            success_url=f"{payload.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}&booking_id={booking['id']}",
            cancel_url=f"{payload.origin_url}/payment/cancel?booking_id={booking['id']}",
            metadata={
                "booking_id": booking["id"],
                "user_id": user["id"],
                "pnr": booking["pnr"],
            },
        )
        try:
            session = await checkout.create_checkout_session(req)
        except Exception as e:
            logger.exception("Stripe checkout create failed")
            raise HTTPException(500, f"Payment gateway error: {str(e)[:200]}")

        await db.payment_transactions.insert_one({
            "session_id": session.session_id,
            "booking_id": booking["id"],
            "user_id": user["id"],
            "amount_inr": amount,
            "amount_usd": amount_usd,
            "currency": "usd",
            "status": "initiated",
            "payment_status": "pending",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        await db.bookings.update_one(
            {"id": booking["id"]},
            {"$set": {"stripe_session_id": session.session_id}},
        )
        return {"checkout_url": session.url, "session_id": session.session_id}

    async def _finalize_paid_booking(booking_id: str, stripe_session_id: Optional[str], stripe_payment_intent: Optional[str]):
        booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
        if not booking or booking.get("payment_status") == "paid":
            return
        # Deduct wallet if used
        if booking.get("use_wallet"):
            wallet_used = float(booking["price_breakdown"].get("wallet_used", 0))
            if wallet_used > 0:
                await db.users.update_one(
                    {"id": booking["user_id"]},
                    {"$inc": {"wallet_balance": -wallet_used}},
                )
        # Decrement available seats
        for fid in [booking.get("flight_id"), booking.get("return_flight_id")]:
            if fid:
                await db.flights.update_one(
                    {"id": fid},
                    {"$inc": {"available_seats": -len(booking["passengers"])}},
                )
        await db.bookings.update_one(
            {"id": booking_id},
            {"$set": {
                "status": "confirmed",
                "payment_status": "paid",
                "stripe_payment_intent": stripe_payment_intent,
                "confirmed_at": datetime.now(timezone.utc).isoformat(),
            }},
        )
        # Send confirmation email with PDF ticket (real via Resend if configured, otherwise MOCKED)
        try:
            fresh_booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
            flight = await db.flights.find_one({"id": fresh_booking["flight_id"]}, {"_id": 0})
            from pdf_ticket import generate_ticket_pdf
            from email_service import send_booking_confirmation
            pdf_bytes = generate_ticket_pdf(fresh_booking, flight)
            result = await send_booking_confirmation(fresh_booking, flight, pdf_bytes)
            await db.bookings.update_one(
                {"id": booking_id},
                {"$set": {"email_delivery": result}},
            )
        except Exception as e:
            logger.warning(f"Email delivery failed for {booking_id}: {e}")
        logger.info(f"Booking confirmed: {booking['pnr']} for {booking['contact_email']}")

    # ---------- Payment status polling ----------
    @router.get("/payments/status/{session_id}")
    async def payment_status(session_id: str, request: Request):
        if session_id == "wallet_only":
            return {"session_id": session_id, "status": "completed", "payment_status": "paid"}
        record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
        if not record:
            raise HTTPException(404, "Transaction not found")

        # If still pending, poll Stripe directly (webhook fallback)
        if record.get("payment_status") != "paid":
            try:
                host_url = str(request.base_url)
                checkout = _get_stripe_checkout(host_url)
                status_resp = await checkout.get_checkout_status(session_id)
                if status_resp.payment_status == "paid" or status_resp.status == "complete":
                    await db.payment_transactions.update_one(
                        {"session_id": session_id, "payment_status": {"$ne": "paid"}},
                        {"$set": {
                            "status": "completed",
                            "payment_status": "paid",
                            "updated_at": datetime.now(timezone.utc).isoformat(),
                        }},
                    )
                    booking_id = record.get("booking_id")
                    if booking_id:
                        await _finalize_paid_booking(booking_id, session_id, None)
                    record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
            except Exception as e:
                logger.warning(f"Stripe poll failed for {session_id}: {e}")

        return {
            "session_id": record["session_id"],
            "status": record["status"],
            "payment_status": record["payment_status"],
            "booking_id": record.get("booking_id"),
        }

    # ---------- Webhook ----------
    @router.post("/webhook/stripe")
    async def stripe_webhook(request: Request):
        body = await request.body()
        sig = request.headers.get("Stripe-Signature", "")
        host_url = str(request.base_url)
        checkout = _get_stripe_checkout(host_url)
        try:
            resp = await checkout.handle_webhook(body, sig)
        except Exception as e:
            logger.warning(f"Webhook verification failed: {e}")
            raise HTTPException(400, "Invalid webhook")

        session_id = resp.session_id
        payment_status = resp.payment_status
        if payment_status == "paid":
            await db.payment_transactions.update_one(
                {"session_id": session_id, "payment_status": {"$ne": "paid"}},
                {"$set": {
                    "status": "completed",
                    "payment_status": "paid",
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }},
            )
            record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
            if record and record.get("booking_id"):
                await _finalize_paid_booking(record["booking_id"], session_id, None)
        return {"received": True}

    # ---------- My bookings ----------
    @router.get("/bookings")
    async def my_bookings(user: dict = Depends(get_current_user)):
        items = await db.bookings.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
        return items

    @router.get("/bookings/{booking_id}")
    async def get_booking(booking_id: str, user: dict = Depends(get_current_user)):
        booking = await db.bookings.find_one({"id": booking_id, "user_id": user["id"]}, {"_id": 0})
        if not booking:
            raise HTTPException(404, "Booking not found")
        return booking

    @router.post("/bookings/{booking_id}/cancel")
    async def cancel_booking(booking_id: str, user: dict = Depends(get_current_user)):
        booking = await db.bookings.find_one({"id": booking_id, "user_id": user["id"]}, {"_id": 0})
        if not booking:
            raise HTTPException(404, "Booking not found")
        if booking["status"] == "cancelled":
            raise HTTPException(400, "Already cancelled")
        # refund to wallet if paid
        if booking["payment_status"] == "paid":
            refund_amount = float(booking["price_breakdown"]["final_price"]) * 0.85  # 15% cancellation fee
            await db.users.update_one({"id": user["id"]}, {"$inc": {"wallet_balance": refund_amount}})
            await db.bookings.update_one(
                {"id": booking_id},
                {"$set": {"status": "cancelled", "cancelled_at": datetime.now(timezone.utc).isoformat(), "refund_amount": refund_amount}},
            )
            return {"success": True, "refund_amount": refund_amount, "message": "Refund credited to wallet"}
        else:
            await db.bookings.update_one({"id": booking_id}, {"$set": {"status": "cancelled"}})
            return {"success": True, "refund_amount": 0}

    # ---------- Ticket PDF ----------
    @router.get("/bookings/{booking_id}/ticket")
    async def download_ticket(booking_id: str, user: dict = Depends(get_current_user)):
        booking = await db.bookings.find_one({"id": booking_id, "user_id": user["id"]}, {"_id": 0})
        if not booking:
            raise HTTPException(404, "Booking not found")
        if booking["payment_status"] != "paid":
            raise HTTPException(400, "Booking not confirmed")
        flight = await db.flights.find_one({"id": booking["flight_id"]}, {"_id": 0})
        pdf = generate_ticket_pdf(booking, flight)
        return FastResponse(
            content=pdf,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=SkyBook_{booking['pnr']}.pdf"},
        )

    # ---------- Seat map (dynamic per flight) ----------
    @router.get("/flights/{flight_id}/seatmap")
    async def get_seatmap(flight_id: str):
        flight = await db.flights.find_one({"id": flight_id}, {"_id": 0})
        if not flight:
            raise HTTPException(404, "Flight not found")

        cabin = flight["cabin_class"]
        rows_config = {
            "economy": {"rows": 25, "cols": "ABCDEF", "premium_rows": [1, 2, 3]},
            "premium_economy": {"rows": 10, "cols": "ABCD", "premium_rows": []},
            "business": {"rows": 8, "cols": "ABEF", "premium_rows": []},
            "first": {"rows": 4, "cols": "AF", "premium_rows": []},
        }
        conf = rows_config.get(cabin, rows_config["economy"])
        rng = random.Random(hash(flight_id) & 0xFFFFFFFF)
        seats = []
        occupied = flight["total_seats"] - flight["available_seats"]
        all_positions = [(r, c) for r in range(1, conf["rows"] + 1) for c in conf["cols"]]
        occupied_set = set(rng.sample(range(len(all_positions)), min(occupied, len(all_positions))))
        for idx, (r, col) in enumerate(all_positions):
            is_premium = r in conf["premium_rows"]
            seats.append({
                "row": r,
                "col": col,
                "label": f"{r}{col}",
                "status": "occupied" if idx in occupied_set else "available",
                "class": "premium" if is_premium else cabin,
                "extra_fee": 300 if is_premium else 0,
            })
        return {"cabin": cabin, "cols": list(conf["cols"]), "seats": seats}

    return router


def create_admin_router(db: AsyncIOMotorDatabase, require_roles):
    router = APIRouter(prefix="/api/admin")

    def flight_scope(user: dict) -> dict:
        if user["role"] == "admin":
            return {}
        code = user.get("airline_code")
        if not code:
            raise HTTPException(403, "No airline assigned")
        return {"airline_code": code}

    # ---- Flights CRUD ----
    class FlightCreate(BaseModel):
        flight_number: str = Field(min_length=2, max_length=20)
        airline_code: str
        source_code: str
        destination_code: str
        departure_time: str
        arrival_time: str
        duration_minutes: int = Field(gt=0)
        stops: int = Field(default=0, ge=0, le=2)
        layover_city: Optional[str] = None
        aircraft: str
        cabin_class: Literal["economy", "premium_economy", "business", "first"] = "economy"
        base_fare: float = Field(ge=0)
        tax: float = Field(default=0, ge=0)
        convenience_fee: float = Field(default=150, ge=0)
        total_seats: int = Field(default=180, ge=1, le=900)
        available_seats: int = Field(default=180, ge=0, le=900)
        refundable: bool = True
        meals_included: bool = False
        baggage_kg: int = 15
        cabin_baggage_kg: int = 7
        terminal_source: str = "T1"
        terminal_destination: str = "T1"
        active: bool = True

    class FlightUpdate(BaseModel):
        base_fare: Optional[float] = Field(default=None, ge=0)
        available_seats: Optional[int] = Field(default=None, ge=0, le=900)
        active: Optional[bool] = None
        refundable: Optional[bool] = None
        cabin_class: Optional[Literal["economy", "premium_economy", "business", "first"]] = None
        departure_time: Optional[str] = None
        arrival_time: Optional[str] = None

    @router.get("/flights")
    async def list_flights(
        limit: int = Query(default=100, ge=1, le=200), offset: int = Query(default=0, ge=0),
        airline: Optional[str] = None, destination: Optional[str] = None,
        cabin: Optional[Literal["economy", "premium_economy", "business", "first"]] = None,
        user=Depends(require_roles("admin", "airline_manager")),
    ):
        query = {"archived": {"$ne": True}}
        if airline:
            query["airline_code"] = airline.upper()
        if destination:
            query["destination_code"] = destination.upper()
        if cabin:
            query["cabin_class"] = cabin
        query.update(flight_scope(user))
        items = await db.flights.find(query, {"_id": 0}).sort([("departure_time", -1), ("id", 1)]).skip(offset).limit(limit).to_list(limit)
        return items

    @router.post("/flights")
    async def create_flight(payload: FlightCreate, user=Depends(require_roles("admin", "airline_manager"))):
        airline_code = payload.airline_code.upper()
        if flight_scope(user).get("airline_code", airline_code) != airline_code:
            raise HTTPException(403, "Manage flights for your assigned airline only")
        airline = await db.airlines.find_one({"code": airline_code}, {"_id": 0})
        if not airline:
            raise HTTPException(400, "Airline not found")
        if payload.source_code.upper() == payload.destination_code.upper():
            raise HTTPException(400, "Departure and destination airports must differ")
        src_ap = await db.airports.find_one({"code": payload.source_code.upper()}, {"_id": 0})
        dst_ap = await db.airports.find_one({"code": payload.destination_code.upper()}, {"_id": 0})
        if not src_ap or not dst_ap:
            raise HTTPException(400, "Select two existing airports")
        if payload.available_seats > payload.total_seats:
            raise HTTPException(400, "Available seats cannot exceed capacity")
        departure, arrival = flight_times(payload.departure_time, payload.arrival_time)
        doc = {
            "id": str(uuid.uuid4()),
            **payload.model_dump(),
            "airline_code": airline_code,
            "source_code": src_ap["code"],
            "destination_code": dst_ap["code"],
            "departure_time": departure.isoformat(),
            "arrival_time": arrival.isoformat(),
            "duration_minutes": int((arrival - departure).total_seconds() // 60),
            "airline_id": airline["id"],
            "airline_name": airline["name"],
            "airline_color": airline["color"],
            "airline_rating": airline.get("rating", 4.0),
            "source_city": src_ap["city"],
            "destination_city": dst_ap["city"],
            "tags": [],
        }
        await db.flights.insert_one(doc)
        doc.pop("_id", None)
        return doc

    def flight_times(departure_time: str, arrival_time: str):
        try:
            departure, arrival = (datetime.fromisoformat(value) for value in (departure_time, arrival_time))
            if not departure.tzinfo or not arrival.tzinfo or (arrival - departure).total_seconds() < 60:
                raise ValueError
        except (TypeError, ValueError):
            raise HTTPException(400, "Enter departure and arrival with time zones. Arrival must follow departure.")
        return departure.astimezone(timezone.utc), arrival.astimezone(timezone.utc)

    @router.patch("/flights/{flight_id}")
    async def update_flight(flight_id: str, payload: FlightUpdate, user=Depends(require_roles("admin", "airline_manager"))):
        updates = {k: v for k, v in payload.model_dump().items() if v is not None}
        if not updates:
            raise HTTPException(400, "No fields to update")
        query = {"id": flight_id, "archived": {"$ne": True}, **flight_scope(user)}
        flight = await db.flights.find_one(query)
        if not flight:
            raise HTTPException(404, "Flight not found")
        if "available_seats" in updates and updates["available_seats"] > flight["total_seats"]:
            raise HTTPException(400, "Available seats cannot exceed capacity")
        if "departure_time" in updates or "arrival_time" in updates:
            departure, arrival = flight_times(
                updates.get("departure_time", flight["departure_time"]), updates.get("arrival_time", flight["arrival_time"])
            )
            updates.update(departure_time=departure.isoformat(), arrival_time=arrival.isoformat(),
                           duration_minutes=int((arrival - departure).total_seconds() // 60))
        res = await db.flights.update_one(query, {"$set": updates})
        if res.matched_count == 0:
            raise HTTPException(404, "Flight not found")
        f = await db.flights.find_one(query, {"_id": 0})
        return f

    @router.delete("/flights/{flight_id}")
    async def delete_flight(flight_id: str, user=Depends(require_roles("admin"))):
        res = await db.flights.update_one(
            {"id": flight_id, "archived": {"$ne": True}},
            {"$set": {"active": False, "archived": True}},
        )
        if res.matched_count == 0:
            raise HTTPException(404, "Flight not found")
        return {"success": True}

    # ---- Airports CRUD ----
    class AirportDetails(BaseModel):
        name: str = Field(min_length=2, max_length=120)
        city: str = Field(min_length=2, max_length=100)
        country: str = Field(min_length=2, max_length=100)
        timezone: Optional[str] = None

    class AirportIn(AirportDetails):
        code: str = Field(pattern=r"^[A-Za-z]{3}$")

    @router.put("/airports/{code}/photo")
    async def update_airport_photo(code: str, photo: AirportPhoto, user=Depends(require_roles("admin"))):
        if photo.url.scheme != "https" or photo.source_url.scheme != "https" or photo.license_url.scheme != "https":
            raise HTTPException(400, "Photo, source, and license links must use HTTPS")
        result = await db.airports.update_one({"code": code.upper()}, {"$set": {"photo": photo.model_dump(mode="json")}})
        if not result.matched_count:
            raise HTTPException(404, "Airport not found")
        return photo

    @router.post("/airports")
    async def create_airport(payload: AirportIn, user=Depends(require_roles("admin"))):
        payload.code = payload.code.upper()
        if await db.airports.find_one({"code": payload.code}):
            raise HTTPException(400, "Code already exists")
        doc = {"id": str(uuid.uuid4()), **payload.model_dump()}
        await db.airports.insert_one(doc)
        doc.pop("_id", None)
        return doc

    @router.put("/airports/{code}")
    async def edit_airport(code: str, payload: AirportDetails, user=Depends(require_roles("admin"))):
        code = code.upper()
        updates = payload.model_dump(exclude_unset=True)
        result = await db.airports.update_one({"code": code}, {"$set": updates})
        if not result.matched_count:
            raise HTTPException(404, "Airport not found")
        await db.flights.update_many({"source_code": code}, {"$set": {"source_city": payload.city}})
        await db.flights.update_many({"destination_code": code}, {"$set": {"destination_city": payload.city}})
        return await db.airports.find_one({"code": code}, {"_id": 0})

    @router.delete("/airports/{code}")
    async def delete_airport(code: str, user=Depends(require_roles("admin"))):
        res = await db.airports.delete_one({"code": code.upper()})
        if res.deleted_count == 0:
            raise HTTPException(404, "Airport not found")
        return {"success": True}

    # ---- Airlines CRUD ----
    class AirlineDetails(BaseModel):
        name: str = Field(min_length=2, max_length=120)
        color: str = Field(default="#1E3A8A", pattern=r"^#[0-9a-fA-F]{6}$")
        rating: float = Field(default=4.0, ge=1, le=5)

    class AirlineIn(AirlineDetails):
        code: str = Field(pattern=r"^[A-Za-z0-9]{2,3}$")

    @router.post("/airlines")
    async def create_airline(payload: AirlineIn, user=Depends(require_roles("admin"))):
        payload.code = payload.code.upper()
        if await db.airlines.find_one({"code": payload.code}):
            raise HTTPException(400, "Code already exists")
        doc = {"id": str(uuid.uuid4()), "logo": payload.code, **payload.model_dump()}
        await db.airlines.insert_one(doc)
        doc.pop("_id", None)
        return doc

    @router.put("/airlines/{code}")
    async def edit_airline(code: str, payload: AirlineDetails, user=Depends(require_roles("admin"))):
        code = code.upper()
        result = await db.airlines.update_one({"code": code}, {"$set": payload.model_dump()})
        if not result.matched_count:
            raise HTTPException(404, "Airline not found")
        await db.flights.update_many({"airline_code": code}, {
            "$set": {"airline_name": payload.name, "airline_color": payload.color, "airline_rating": payload.rating},
        })
        return await db.airlines.find_one({"code": code}, {"_id": 0})

    @router.delete("/airlines/{code}")
    async def delete_airline(code: str, user=Depends(require_roles("admin"))):
        res = await db.airlines.delete_one({"code": code.upper()})
        if res.deleted_count == 0:
            raise HTTPException(404, "Airline not found")
        return {"success": True}

    # ---- Coupons CRUD ----
    class CouponIn(BaseModel):
        code: str
        title: str
        description: str
        discount_type: Literal["percentage", "flat"]
        discount_value: float
        max_discount: float
        min_fare: float
        category: str = "promo"
        active: bool = True

    class CouponUpdate(BaseModel):
        active: Optional[bool] = None
        title: Optional[str] = None
        description: Optional[str] = None
        discount_type: Optional[Literal["percentage", "flat"]] = None
        discount_value: Optional[float] = Field(default=None, ge=0)
        max_discount: Optional[float] = Field(default=None, ge=0)
        min_fare: Optional[float] = Field(default=None, ge=0)
        category: Optional[str] = None

    @router.get("/coupons")
    async def list_all_coupons(user=Depends(require_roles("admin"))):
        items = await db.coupons.find({}, {"_id": 0}).to_list(500)
        return items

    @router.post("/coupons")
    async def create_coupon(payload: CouponIn, user=Depends(require_roles("admin"))):
        payload.code = payload.code.upper()
        if await db.coupons.find_one({"code": payload.code}):
            raise HTTPException(400, "Coupon exists")
        doc = {"id": str(uuid.uuid4()), **payload.model_dump()}
        await db.coupons.insert_one(doc)
        doc.pop("_id", None)
        return doc

    @router.patch("/coupons/{code}")
    async def update_coupon(code: str, payload: CouponUpdate, user=Depends(require_roles("admin"))):
        updates = {k: v for k, v in payload.model_dump().items() if v is not None}
        if "discount_type" in updates or "discount_value" in updates:
            original = await db.coupons.find_one({"code": code.upper()})
            if not original:
                raise HTTPException(404, "Coupon not found")
            combined = {**original, **updates}
            if combined["discount_type"] == "percentage" and combined["discount_value"] > 100:
                raise HTTPException(400, "Percentage discounts must be between 0 and 100")
        res = await db.coupons.update_one({"code": code.upper()}, {"$set": updates})
        if res.matched_count == 0:
            raise HTTPException(404, "Coupon not found")
        c = await db.coupons.find_one({"code": code.upper()}, {"_id": 0})
        return c

    @router.delete("/coupons/{code}")
    async def delete_coupon(code: str, user=Depends(require_roles("admin"))):
        res = await db.coupons.delete_one({"code": code.upper()})
        if res.deleted_count == 0:
            raise HTTPException(404, "Coupon not found")
        return {"success": True}

    # ---- All bookings (admin view) ----
    @router.get("/bookings")
    async def all_bookings(
        q: str = Query(default="", max_length=120),
        status: Optional[Literal["confirmed", "pending_payment", "cancelled"]] = None,
        offset: int = Query(default=0, ge=0), limit: int = Query(default=100, ge=1, le=200),
        user=Depends(require_roles("admin")),
    ):
        query = {"status": status} if status else {}
        if q.strip():
            search = {"$regex": re.escape(q.strip()), "$options": "i"}
            query["$or"] = [{"pnr": search}, {"contact_email": search}]
        items = await db.bookings.find(query, {"_id": 0}).sort([("created_at", -1), ("id", 1)]).skip(offset).limit(limit).to_list(limit)
        return items

    return router
