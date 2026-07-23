"""SkyBook Pro Phase 2 — booking / payments / admin CRUD tests."""
import os
import time
from datetime import datetime, timezone, timedelta

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://airline-hub-dev.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@skybookpro.com"
ADMIN_PASSWORD = "Admin@123"
CUSTOMER_EMAIL = "customer@skybookpro.com"
CUSTOMER_PASSWORD = "Customer@123"


def _auth(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="session")
def s():
    return requests.Session()


@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def customer_token():
    r = requests.post(f"{API}/auth/login", json={"email": CUSTOMER_EMAIL, "password": CUSTOMER_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def future_date():
    return (datetime.now(timezone.utc).date() + timedelta(days=14)).isoformat()


@pytest.fixture(scope="session")
def search_flights(future_date):
    # Try multiple future dates to ensure we have results
    for delta in [14, 7, 21, 3, 1, 0]:
        d = (datetime.now(timezone.utc).date() + timedelta(days=delta)).isoformat()
        r = requests.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "BOM", "departure_date": d,
            "cabin_class": "economy", "adults": 1
        })
        assert r.status_code == 200, r.text
        data = r.json()
        if data["count"] >= 1:
            return data["flights"], d
    pytest.skip("No outbound flights found in any test date")


@pytest.fixture(scope="session")
def return_flights():
    for delta in [1, 2, 3, 5, 7, 10, 14, 21, 28]:
        d = (datetime.now(timezone.utc).date() + timedelta(days=delta)).isoformat()
        r = requests.post(f"{API}/flights/search", json={
            "source": "BOM", "destination": "DEL", "departure_date": d,
            "cabin_class": "economy", "adults": 1
        })
        if r.status_code == 200 and r.json()["count"] >= 1:
            return r.json()["flights"], d
    return None, None


# ---------- Phase 1 Sanity ----------
class TestPhase1Sanity:
    def test_admin_login(self, admin_token):
        assert admin_token

    def test_customer_login(self, customer_token):
        assert customer_token

    def test_flight_search_future_date(self, search_flights):
        flights, d = search_flights
        assert len(flights) >= 1

    def test_admin_analytics(self, admin_token):
        r = requests.get(f"{API}/admin/analytics", headers=_auth(admin_token))
        assert r.status_code == 200
        assert "kpis" in r.json()


# ---------- Seatmap ----------
class TestSeatmap:
    def test_seatmap_shape(self, search_flights):
        flights, _ = search_flights
        fid = flights[0]["id"]
        r = requests.get(f"{API}/flights/{fid}/seatmap")
        assert r.status_code == 200
        data = r.json()
        for k in ("cabin", "cols", "seats"):
            assert k in data
        assert isinstance(data["seats"], list) and len(data["seats"]) > 0
        s0 = data["seats"][0]
        for k in ("row", "col", "label", "status", "class"):
            assert k in s0
        assert s0["status"] in ("occupied", "available")

    def test_seatmap_occupied_matches(self, search_flights):
        flights, _ = search_flights
        f = flights[0]
        r = requests.get(f"{API}/flights/{f['id']}/seatmap")
        assert r.status_code == 200
        seats = r.json()["seats"]
        occupied = sum(1 for s in seats if s["status"] == "occupied")
        expected = f["total_seats"] - f["available_seats"]
        # allow +/- (capped at total seats in map)
        assert occupied <= expected + 5 and occupied >= min(expected, len(seats)) - 5

    def test_seatmap_not_found(self):
        r = requests.get(f"{API}/flights/does-not-exist/seatmap")
        assert r.status_code == 404


# ---------- Bookings ----------
class TestBookings:
    def test_create_booking_no_auth(self, search_flights):
        flights, _ = search_flights
        r = requests.post(f"{API}/bookings", json={
            "flight_id": flights[0]["id"],
            "passengers": [{"first_name": "John", "last_name": "Doe", "type": "adult"}],
            "contact_email": "john@example.com",
        })
        assert r.status_code == 401

    def test_create_booking_ok(self, customer_token, search_flights):
        flights, _ = search_flights
        r = requests.post(f"{API}/bookings", headers=_auth(customer_token), json={
            "flight_id": flights[0]["id"],
            "passengers": [{"first_name": "TESTFN", "last_name": "TESTLN", "type": "adult"}],
            "contact_email": "test@example.com",
        })
        assert r.status_code == 200, r.text
        b = r.json()
        assert b["status"] == "pending_payment"
        assert b["payment_status"] == "unpaid"
        assert b.get("pnr") and len(b["pnr"]) == 6
        assert b["price_breakdown"]["final_price"] > 0
        # save id for later
        pytest.booking_id_pending = b["id"]

    def test_create_booking_with_coupon(self, customer_token, search_flights):
        flights, _ = search_flights
        r = requests.post(f"{API}/bookings", headers=_auth(customer_token), json={
            "flight_id": flights[0]["id"],
            "passengers": [{"first_name": "COUP", "last_name": "USER", "type": "adult"}],
            "contact_email": "test@example.com",
            "coupon_code": "WELCOME500",
        })
        assert r.status_code == 200, r.text
        b = r.json()
        ob = b["outbound_breakdown"]
        # coupon discount should be reflected in breakdown savings
        has_coupon = ("coupon_discount" in ob and ob["coupon_discount"] > 0) or (ob.get("total_savings", 0) > 0)
        assert has_coupon, f"Coupon discount not applied: {ob}"

    def test_create_roundtrip(self, customer_token, search_flights, return_flights):
        flights, _ = search_flights
        ret_flights, _ = return_flights
        if not ret_flights:
            pytest.skip("No return flights available")
        r = requests.post(f"{API}/bookings", headers=_auth(customer_token), json={
            "flight_id": flights[0]["id"],
            "return_flight_id": ret_flights[0]["id"],
            "passengers": [{"first_name": "RT", "last_name": "USER", "type": "adult"}],
            "contact_email": "test@example.com",
        })
        assert r.status_code == 200, r.text
        b = r.json()
        ob = b["outbound_breakdown"]["final_price"]
        rb = b["return_breakdown"]["final_price"]
        combined = b["price_breakdown"]["final_price"]
        assert abs(combined - (ob + rb)) < 1.0

    def test_bad_passenger(self, customer_token, search_flights):
        flights, _ = search_flights
        r = requests.post(f"{API}/bookings", headers=_auth(customer_token), json={
            "flight_id": flights[0]["id"],
            "passengers": [{"first_name": "C", "last_name": "K", "type": "child"}],
            "contact_email": "test@example.com",
        })
        assert r.status_code == 400

    def test_my_bookings(self, customer_token):
        r = requests.get(f"{API}/bookings", headers=_auth(customer_token))
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list) and len(items) >= 1


# ---------- Payments ----------
class TestPayments:
    def test_checkout_creates_session(self, customer_token, search_flights):
        flights, _ = search_flights
        # create fresh booking first
        rb = requests.post(f"{API}/bookings", headers=_auth(customer_token), json={
            "flight_id": flights[0]["id"],
            "passengers": [{"first_name": "PAY", "last_name": "USER", "type": "adult"}],
            "contact_email": "pay@example.com",
        })
        assert rb.status_code == 200
        bid = rb.json()["id"]
        pytest.booking_id_for_payment = bid

        r = requests.post(f"{API}/payments/checkout", headers=_auth(customer_token), json={
            "booking_id": bid,
            "origin_url": "https://example.com",
        })
        assert r.status_code == 200, r.text
        data = r.json()
        assert "checkout_url" in data and "session_id" in data
        assert data["checkout_url"].startswith("http")
        pytest.stripe_session_id = data["session_id"]

    def test_payment_status_polling(self, customer_token):
        sid = getattr(pytest, "stripe_session_id", None)
        if not sid:
            pytest.skip("No session_id")
        r = requests.get(f"{API}/payments/status/{sid}")
        assert r.status_code == 200
        data = r.json()
        assert "payment_status" in data
        assert data["payment_status"] in ("pending", "paid", "initiated")

    def test_payment_status_wallet_only(self):
        r = requests.get(f"{API}/payments/status/wallet_only")
        assert r.status_code == 200
        assert r.json()["payment_status"] == "paid"


# ---------- Cancel & Ticket ----------
class TestCancelAndTicket:
    def test_ticket_pending_payment_400(self, customer_token):
        bid = getattr(pytest, "booking_id_pending", None)
        if not bid:
            pytest.skip("no pending booking id")
        r = requests.get(f"{API}/bookings/{bid}/ticket", headers=_auth(customer_token))
        assert r.status_code == 400

    def test_ticket_after_marking_paid(self, customer_token, search_flights):
        # create booking then mark paid via mongo directly
        flights, _ = search_flights
        rb = requests.post(f"{API}/bookings", headers=_auth(customer_token), json={
            "flight_id": flights[0]["id"],
            "passengers": [{"first_name": "TIX", "last_name": "USER", "type": "adult"}],
            "contact_email": "tix@example.com",
        })
        bid = rb.json()["id"]
        # mark paid using pymongo
        import pymongo
        # Load backend .env so we pick up correct DB_NAME
        from dotenv import load_dotenv
        load_dotenv("/app/backend/.env")
        mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017").strip('"')
        db_name = os.environ.get("DB_NAME", "skybook_pro").strip('"')
        client = pymongo.MongoClient(mongo_url)
        client[db_name].bookings.update_one(
            {"id": bid},
            {"$set": {"payment_status": "paid", "status": "confirmed"}},
        )
        r = requests.get(f"{API}/bookings/{bid}/ticket", headers=_auth(customer_token))
        assert r.status_code == 200, r.text
        assert r.headers.get("content-type") == "application/pdf"
        assert len(r.content) > 2048
        pytest.booking_id_paid = bid

    def test_cancel_unpaid(self, customer_token, search_flights):
        flights, _ = search_flights
        rb = requests.post(f"{API}/bookings", headers=_auth(customer_token), json={
            "flight_id": flights[0]["id"],
            "passengers": [{"first_name": "CAN", "last_name": "UP", "type": "adult"}],
            "contact_email": "c@e.com",
        })
        bid = rb.json()["id"]
        r = requests.post(f"{API}/bookings/{bid}/cancel", headers=_auth(customer_token))
        assert r.status_code == 200
        d = r.json()
        assert d["success"] is True
        assert d["refund_amount"] == 0

    def test_cancel_paid_refund(self, customer_token):
        bid = getattr(pytest, "booking_id_paid", None)
        if not bid:
            pytest.skip("no paid booking")
        r = requests.post(f"{API}/bookings/{bid}/cancel", headers=_auth(customer_token))
        assert r.status_code == 200
        d = r.json()
        assert d["success"] is True
        assert d["refund_amount"] > 0


# ---------- Admin CRUD ----------
class TestAdminCRUD:
    def test_admin_list_flights(self, admin_token):
        r = requests.get(f"{API}/admin/flights?limit=5", headers=_auth(admin_token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_admin_patch_flight(self, admin_token):
        r = requests.get(f"{API}/admin/flights?limit=1", headers=_auth(admin_token))
        fid = r.json()[0]["id"]
        r2 = requests.patch(f"{API}/admin/flights/{fid}", headers=_auth(admin_token),
                           json={"active": False})
        assert r2.status_code == 200
        assert r2.json()["active"] is False
        # restore
        requests.patch(f"{API}/admin/flights/{fid}", headers=_auth(admin_token),
                       json={"active": True})

    def test_admin_delete_flight_requires_admin(self, customer_token):
        r = requests.delete(f"{API}/admin/flights/fake", headers=_auth(customer_token))
        assert r.status_code in (401, 403)

    def test_airline_crud(self, admin_token):
        code = f"T{int(time.time()) % 100000}"
        r = requests.post(f"{API}/admin/airlines", headers=_auth(admin_token),
                          json={"code": code, "name": "Test Airline"})
        assert r.status_code == 200, r.text
        # duplicate
        r2 = requests.post(f"{API}/admin/airlines", headers=_auth(admin_token),
                           json={"code": code, "name": "Dup"})
        assert r2.status_code == 400
        # delete
        r3 = requests.delete(f"{API}/admin/airlines/{code}", headers=_auth(admin_token))
        assert r3.status_code == 200

    def test_airport_crud(self, admin_token):
        code = f"T{int(time.time()) % 1000}"
        r = requests.post(f"{API}/admin/airports", headers=_auth(admin_token),
                          json={"code": code, "name": "TestAir", "city": "TestCity", "country": "IN"})
        assert r.status_code == 200
        r2 = requests.delete(f"{API}/admin/airports/{code}", headers=_auth(admin_token))
        assert r2.status_code == 200

    def test_coupon_crud(self, admin_token):
        code = f"TEST{int(time.time()) % 100000}"
        r = requests.post(f"{API}/admin/coupons", headers=_auth(admin_token), json={
            "code": code, "title": "T", "description": "d",
            "discount_type": "flat", "discount_value": 100,
            "max_discount": 100, "min_fare": 1000,
        })
        assert r.status_code == 200, r.text
        r2 = requests.patch(f"{API}/admin/coupons/{code}", headers=_auth(admin_token),
                            json={"active": False})
        assert r2.status_code == 200
        assert r2.json()["active"] is False
        r3 = requests.delete(f"{API}/admin/coupons/{code}", headers=_auth(admin_token))
        assert r3.status_code == 200
