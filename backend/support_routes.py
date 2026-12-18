"""Seat lock + Support workspace routes."""
import uuid
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Literal

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorDatabase

logger = logging.getLogger("skybook.support")

SEAT_LOCK_TTL_SECONDS = 10 * 60  # 10 minutes


class SeatLockRequest(BaseModel):
    flight_id: str
    seat: str
    booking_session_id: str  # client-generated stable id for this booking-in-progress


class SeatLockReleaseRequest(BaseModel):
    flight_id: str
    seat: str
    booking_session_id: str


class RefundRequestCreate(BaseModel):
    booking_id: str
    reason: str = Field(min_length=3, max_length=500)


class SupportMessageCreate(BaseModel):
    booking_id: str
    body: str = Field(min_length=1, max_length=2000)


class RefundDecision(BaseModel):
    approve: bool
    refund_amount: float = Field(ge=0)
    note: str = ""


def create_extra_routes(db: AsyncIOMotorDatabase, get_current_user, require_roles):
    router = APIRouter(prefix="/api")

    # ---------- Seat Locks ----------
    async def _cleanup_expired_locks(flight_id: str):
        now = datetime.now(timezone.utc)
        await db.seat_locks.delete_many({
            "flight_id": flight_id,
            "expires_at": {"$lt": now.isoformat()},
        })

    @router.get("/flights/{flight_id}/seat-locks")
    async def get_seat_locks(flight_id: str):
        """Public: returns list of currently locked seats for a flight."""
        await _cleanup_expired_locks(flight_id)
        docs = await db.seat_locks.find({"flight_id": flight_id}, {"_id": 0, "seat": 1, "booking_session_id": 1, "expires_at": 1}).to_list(500)
        return {"locked_seats": docs}

    @router.post("/seat-locks")
    async def create_seat_lock(payload: SeatLockRequest, user: dict = Depends(get_current_user)):
        await _cleanup_expired_locks(payload.flight_id)
        # Is seat already locked by SOMEONE ELSE?
        existing = await db.seat_locks.find_one({
            "flight_id": payload.flight_id,
            "seat": payload.seat,
            "booking_session_id": {"$ne": payload.booking_session_id},
        })
        if existing:
            raise HTTPException(409, f"Seat {payload.seat} is currently locked by another traveler")

        expires_at = datetime.now(timezone.utc) + timedelta(seconds=SEAT_LOCK_TTL_SECONDS)
        # Upsert on (session, flight, seat)
        await db.seat_locks.update_one(
            {"flight_id": payload.flight_id, "seat": payload.seat, "booking_session_id": payload.booking_session_id},
            {"$set": {
                "flight_id": payload.flight_id,
                "seat": payload.seat,
                "booking_session_id": payload.booking_session_id,
                "user_id": user["id"],
                "created_at": datetime.now(timezone.utc).isoformat(),
                "expires_at": expires_at.isoformat(),
            }},
            upsert=True,
        )
        return {"success": True, "expires_at": expires_at.isoformat(), "seconds_remaining": SEAT_LOCK_TTL_SECONDS}

    @router.delete("/seat-locks")
    async def release_seat_lock(payload: SeatLockReleaseRequest, user: dict = Depends(get_current_user)):
        await db.seat_locks.delete_one({
            "flight_id": payload.flight_id,
            "seat": payload.seat,
            "booking_session_id": payload.booking_session_id,
        })
        return {"success": True}

    # ---------- Refund Requests ----------
    @router.post("/refund-requests")
    async def create_refund_request(payload: RefundRequestCreate, user: dict = Depends(get_current_user)):
        booking = await db.bookings.find_one({"id": payload.booking_id, "user_id": user["id"]}, {"_id": 0})
        if not booking:
            raise HTTPException(404, "Booking not found")
        if booking["payment_status"] != "paid":
            raise HTTPException(400, "Only paid bookings can request refund")

        existing = await db.refund_requests.find_one({"booking_id": payload.booking_id, "status": {"$in": ["pending", "approved"]}})
        if existing:
            raise HTTPException(400, "A refund request is already open for this booking")

        default_refund = round(float(booking["price_breakdown"]["final_price"]) * 0.85, 2)  # default 85%

        doc = {
            "id": str(uuid.uuid4()),
            "booking_id": payload.booking_id,
            "user_id": user["id"],
            "user_email": user["email"],
            "user_name": user["name"],
            "pnr": booking["pnr"],
            "amount_paid": float(booking["price_breakdown"]["final_price"]),
            "requested_amount": default_refund,
            "approved_amount": None,
            "reason": payload.reason,
            "status": "pending",  # pending | approved | rejected
            "created_at": datetime.now(timezone.utc).isoformat(),
            "handled_by": None,
            "handled_at": None,
            "handler_note": None,
        }
        await db.refund_requests.insert_one(doc)
        doc.pop("_id", None)
        return doc

    @router.get("/refund-requests/my")
    async def my_refund_requests(user: dict = Depends(get_current_user)):
        items = await db.refund_requests.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
        return items

    # ---------- Support Messages ----------
    @router.post("/support/messages")
    async def create_support_message(payload: SupportMessageCreate, user: dict = Depends(get_current_user)):
        booking = await db.bookings.find_one({"id": payload.booking_id}, {"_id": 0})
        if not booking:
            raise HTTPException(404, "Booking not found")
        # Customer can post only on own booking; support/admin can post on any.
        if user["role"] not in {"support", "admin"} and booking["user_id"] != user["id"]:
            raise HTTPException(403, "Not your booking")

        doc = {
            "id": str(uuid.uuid4()),
            "booking_id": payload.booking_id,
            "author_id": user["id"],
            "author_name": user["name"],
            "author_role": user["role"],
            "body": payload.body,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.support_messages.insert_one(doc)
        doc.pop("_id", None)
        return doc

    @router.get("/support/messages/{booking_id}")
    async def get_support_messages(booking_id: str, user: dict = Depends(get_current_user)):
        booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
        if not booking:
            raise HTTPException(404, "Booking not found")
        if user["role"] not in {"support", "admin"} and booking["user_id"] != user["id"]:
            raise HTTPException(403, "Not your booking")
        items = await db.support_messages.find({"booking_id": booking_id}, {"_id": 0}).sort("created_at", 1).to_list(500)
        return items

    # ---------- Support Workspace (support & admin) ----------
    @router.get("/support/refund-requests")
    async def list_refund_requests_for_support(
        status: Optional[str] = None,
        user: dict = Depends(require_roles("support", "admin")),
    ):
        query = {}
        if status:
            query["status"] = status
        items = await db.refund_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
        return items

    @router.post("/support/refund-requests/{req_id}/decision")
    async def decide_refund(req_id: str, payload: RefundDecision, user: dict = Depends(require_roles("support", "admin"))):
        req = await db.refund_requests.find_one({"id": req_id}, {"_id": 0})
        if not req:
            raise HTTPException(404, "Request not found")
        if req["status"] != "pending":
            raise HTTPException(400, "Request already decided")

        booking = await db.bookings.find_one({"id": req["booking_id"]}, {"_id": 0})
        if not booking:
            raise HTTPException(404, "Booking not found")

        new_status = "approved" if payload.approve else "rejected"
        # Server-side cap: approved_amount cannot exceed what customer actually paid.
        max_refund = float(booking["price_breakdown"].get("final_price", 0))
        approved_amount = min(payload.refund_amount, max_refund) if payload.approve else 0.0

        await db.refund_requests.update_one(
            {"id": req_id},
            {"$set": {
                "status": new_status,
                "approved_amount": approved_amount,
                "handled_by": user["id"],
                "handler_role": user["role"],
                "handled_at": datetime.now(timezone.utc).isoformat(),
                "handler_note": payload.note,
            }},
        )

        if payload.approve:
            # Credit refund to wallet + mark booking cancelled
            await db.users.update_one(
                {"id": req["user_id"]},
                {"$inc": {"wallet_balance": approved_amount}},
            )
            await db.bookings.update_one(
                {"id": req["booking_id"]},
                {"$set": {
                    "status": "cancelled",
                    "cancelled_at": datetime.now(timezone.utc).isoformat(),
                    "refund_amount": approved_amount,
                    "refund_note": payload.note,
                }},
            )
            # Email
            try:
                from email_service import send_support_message
                await send_support_message(
                    req["user_email"],
                    f"Refund approved — PNR {req['pnr']}",
                    f"Hi {req['user_name']},\n\nGreat news — your refund of ₹{approved_amount:,.2f} has been credited to your SkyBook wallet.\n\nHandler note:\n{payload.note or 'No additional note.'}\n\nThank you for flying with us.",
                )
            except Exception as e:
                logger.warning(f"Refund approval email failed: {e}")
        else:
            try:
                from email_service import send_support_message
                await send_support_message(
                    req["user_email"],
                    f"Refund update — PNR {req['pnr']}",
                    f"Hi {req['user_name']},\n\nWe reviewed your refund request and are unable to approve it at this time.\n\nHandler note:\n{payload.note or 'No additional note.'}\n\nIf you have questions, reply to this email.",
                )
            except Exception as e:
                logger.warning(f"Refund rejection email failed: {e}")

        updated = await db.refund_requests.find_one({"id": req_id}, {"_id": 0})
        return updated

    @router.get("/support/dashboard")
    async def support_dashboard(user: dict = Depends(require_roles("support", "admin"))):
        pending = await db.refund_requests.count_documents({"status": "pending"})
        approved = await db.refund_requests.count_documents({"status": "approved"})
        rejected = await db.refund_requests.count_documents({"status": "rejected"})
        # Total refunded
        pipeline = [{"$match": {"status": "approved"}}, {"$group": {"_id": None, "total": {"$sum": "$approved_amount"}}}]
        total_refunded = 0
        async for d in db.refund_requests.aggregate(pipeline):
            total_refunded = d["total"]
        return {
            "pending_requests": pending,
            "approved_requests": approved,
            "rejected_requests": rejected,
            "total_refunded": total_refunded,
        }

    return router
