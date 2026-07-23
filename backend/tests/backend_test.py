"""SkyBook Pro — backend integration tests (pytest)."""
import os
import time
from datetime import datetime, timezone

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://airline-hub-dev.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@skybookpro.com"
ADMIN_PASSWORD = "Admin@123"
CUSTOMER_EMAIL = "customer@skybookpro.com"
CUSTOMER_PASSWORD = "Customer@123"


# ---------- Fixtures ----------
@pytest.fixture(scope="session")
def s():
    return requests.Session()


@pytest.fixture(scope="session")
def admin_token(s):
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def customer_token(s):
    r = s.post(f"{API}/auth/login", json={"email": CUSTOMER_EMAIL, "password": CUSTOMER_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def auth(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------- Health ----------
class TestHealth:
    def test_root(self, s):
        r = s.get(f"{API}/")
        assert r.status_code == 200
        data = r.json()
        assert data["service"] == "SkyBook Pro"
        assert data["status"] == "ok"


# ---------- Auth ----------
class TestAuth:
    def test_register_customer(self, s):
        email = f"test_{int(time.time()*1000)}@example.com"
        r = s.post(f"{API}/auth/register", json={
            "name": "Test User", "email": email, "password": "Pass@123"
        })
        assert r.status_code == 200, r.text
        data = r.json()
        assert "access_token" in data and "refresh_token" in data
        assert data["user"]["email"] == email
        assert data["user"]["role"] == "customer"

    def test_register_duplicate(self, s):
        r = s.post(f"{API}/auth/register", json={
            "name": "Dup", "email": CUSTOMER_EMAIL, "password": "Pass@123"
        })
        assert r.status_code == 400

    def test_register_admin_coerced_to_customer(self, s):
        email = f"try_admin_{int(time.time()*1000)}@example.com"
        r = s.post(f"{API}/auth/register", json={
            "name": "Try Admin", "email": email, "password": "Pass@123", "role": "admin"
        })
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "customer"

    def test_login_admin(self, s):
        r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200
        data = r.json()
        assert data["user"]["role"] == "admin"
        assert "access_token" in data

    def test_login_wrong_password_401(self, s):
        # use unique email so we don't affect other tests via lockout
        r = s.post(f"{API}/auth/login", json={"email": CUSTOMER_EMAIL, "password": "wrong-pass-xyz"})
        assert r.status_code == 401

    def test_me_with_bearer(self, s, customer_token):
        r = s.get(f"{API}/auth/me", headers=auth(customer_token))
        assert r.status_code == 200
        data = r.json()
        assert data["email"] == CUSTOMER_EMAIL
        assert "password_hash" not in data

    def test_forgot_and_verify_otp(self, s):
        # create fresh user
        email = f"reset_{int(time.time()*1000)}@example.com"
        rr = s.post(f"{API}/auth/register", json={"name": "Reset User", "email": email, "password": "Pass@123"})
        assert rr.status_code == 200, rr.text
        r = s.post(f"{API}/auth/forgot-password", json={"email": email})
        assert r.status_code == 200
        otp = r.json().get("otp")
        assert otp and len(otp) == 6
        r2 = s.post(f"{API}/auth/verify-otp", json={"email": email, "otp": otp, "new_password": "NewPass@123"})
        assert r2.status_code == 200
        # login with new password
        r3 = s.post(f"{API}/auth/login", json={"email": email, "password": "NewPass@123"})
        assert r3.status_code == 200

    def test_me_no_token(self, s):
        r = requests.get(f"{API}/auth/me")  # fresh session, no cookies
        assert r.status_code == 401


# ---------- Airports / Airlines / Coupons ----------
class TestReference:
    def test_airports(self, s):
        r = s.get(f"{API}/airports")
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list) and len(items) >= 20

    def test_airports_search_del(self, s):
        r = s.get(f"{API}/airports", params={"q": "DEL"})
        assert r.status_code == 200
        items = r.json()
        assert any(a["code"] == "DEL" for a in items)

    def test_airlines_count(self, s):
        r = s.get(f"{API}/airlines")
        assert r.status_code == 200
        assert len(r.json()) == 15

    def test_coupons_active(self, s):
        r = s.get(f"{API}/coupons")
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 1
        assert all(c["active"] for c in items)


# ---------- Flights ----------
@pytest.fixture(scope="session")
def search_results(s):
    today = datetime.now(timezone.utc).date().isoformat()
    r = s.post(f"{API}/flights/search", json={
        "source": "DEL", "destination": "BOM", "departure_date": today,
        "cabin_class": "economy", "adults": 1
    })
    assert r.status_code == 200, r.text
    return r.json()


class TestFlightSearch:
    def test_search_basic(self, search_results):
        assert search_results["count"] >= 1
        f = search_results["flights"][0]
        assert "price_preview" in f
        for k in ("final_price", "original_price", "total_savings", "auto_discounts"):
            assert k in f["price_preview"]
        assert "badges" in f

    def test_sort_cheapest(self, s):
        today = datetime.now(timezone.utc).date().isoformat()
        r = s.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "BOM", "departure_date": today,
            "cabin_class": "economy", "adults": 1, "sort_by": "cheapest"
        })
        prices = [f["price_preview"]["final_price"] for f in r.json()["flights"]]
        assert prices == sorted(prices)

    def test_sort_fastest(self, s):
        today = datetime.now(timezone.utc).date().isoformat()
        r = s.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "BOM", "departure_date": today,
            "cabin_class": "economy", "adults": 1, "sort_by": "fastest"
        })
        durs = [f["duration_minutes"] for f in r.json()["flights"]]
        assert durs == sorted(durs)

    def test_stops_filter(self, s):
        today = datetime.now(timezone.utc).date().isoformat()
        r = s.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "BOM", "departure_date": today,
            "cabin_class": "economy", "adults": 1, "stops": 0
        })
        assert all(f["stops"] == 0 for f in r.json()["flights"])

    def test_refundable_filter(self, s):
        today = datetime.now(timezone.utc).date().isoformat()
        r = s.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "BOM", "departure_date": today,
            "cabin_class": "economy", "adults": 1, "refundable": True
        })
        assert all(f["refundable"] is True for f in r.json()["flights"])

    def test_time_bucket_morning(self, s):
        today = datetime.now(timezone.utc).date().isoformat()
        r = s.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "BOM", "departure_date": today,
            "cabin_class": "economy", "adults": 1, "departure_time_bucket": "morning"
        })
        for f in r.json()["flights"]:
            h = datetime.fromisoformat(f["departure_time"]).hour
            assert 6 <= h < 12

    def test_airline_filter(self, s, search_results):
        if search_results["count"] < 1:
            pytest.skip("no results")
        code = search_results["flights"][0]["airline_code"]
        today = datetime.now(timezone.utc).date().isoformat()
        r = s.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "BOM", "departure_date": today,
            "cabin_class": "economy", "adults": 1, "airlines": [code]
        })
        assert all(f["airline_code"] == code for f in r.json()["flights"])

    def test_same_src_dst_400(self, s):
        today = datetime.now(timezone.utc).date().isoformat()
        r = s.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "DEL", "departure_date": today
        })
        assert r.status_code == 400

    def test_bad_date_400(self, s):
        r = s.post(f"{API}/flights/search", json={
            "source": "DEL", "destination": "BOM", "departure_date": "not-a-date"
        })
        assert r.status_code == 400


class TestPriceQuote:
    def test_quote_no_coupon(self, s, search_results):
        fid = search_results["flights"][0]["id"]
        r = s.post(f"{API}/flights/price-quote", json={
            "flight_id": fid, "adults": 2
        })
        assert r.status_code == 200
        b = r.json()["breakdown"]
        for k in ("base_fare", "tax", "gst", "original_price", "final_price", "total_savings", "per_passenger"):
            assert k in b, f"missing {k} in breakdown"

    def test_quote_valid_coupon(self, s, search_results):
        fid = search_results["flights"][0]["id"]
        r = s.post(f"{API}/flights/price-quote", json={
            "flight_id": fid, "adults": 2, "coupon_code": "WELCOME500"
        })
        assert r.status_code == 200
        data = r.json()
        assert data.get("coupon_error") in (None, "")
        b = data["breakdown"]
        # coupon_discount presence
        assert "coupon_discount" in b or "coupon" in b or b.get("total_savings", 0) > 0

    def test_quote_invalid_coupon(self, s, search_results):
        fid = search_results["flights"][0]["id"]
        r = s.post(f"{API}/flights/price-quote", json={
            "flight_id": fid, "adults": 1, "coupon_code": "INVALID"
        })
        assert r.status_code == 200
        assert r.json().get("coupon_error")


# ---------- Admin ----------
class TestAdmin:
    def test_analytics_unauth(self, s):
        r = requests.get(f"{API}/admin/analytics")
        assert r.status_code == 401

    def test_analytics_forbidden_for_customer(self, s, customer_token):
        r = requests.get(f"{API}/admin/analytics", headers=auth(customer_token))
        assert r.status_code == 403

    def test_analytics_admin_ok(self, s, admin_token):
        r = requests.get(f"{API}/admin/analytics", headers=auth(admin_token))
        assert r.status_code == 200
        data = r.json()
        assert "kpis" in data
        assert len(data["sales_graph"]) == 14
        assert "top_routes" in data and "top_airlines" in data

    def test_admin_users_list(self, s, admin_token):
        r = requests.get(f"{API}/admin/users", headers=auth(admin_token))
        assert r.status_code == 200
        users = r.json()
        assert isinstance(users, list) and len(users) >= 2
        for u in users:
            assert "password_hash" not in u
