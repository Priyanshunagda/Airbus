"""Pydantic models for SkyBook Pro."""
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Optional, List, Literal
from datetime import datetime, timezone
import uuid


# ----------- Auth Models -----------
Role = Literal["customer", "admin", "airline_manager", "support"]


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    role: Optional[Role] = "customer"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp: str
    new_password: str = Field(min_length=6, max_length=128)


class UserResponse(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: Role
    wallet_balance: float = 0
    created_at: str


# ----------- Domain Models -----------
class Airport(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    code: str  # IATA
    name: str
    city: str
    country: str
    timezone: Optional[str] = None


class Airline(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    code: str  # IATA (e.g., AI, 6E)
    name: str
    logo: str  # emoji or single-letter monogram color background used on frontend
    color: str
    rating: float = 4.0


class Flight(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    flight_number: str
    airline_id: str
    airline_code: str
    airline_name: str
    airline_color: str
    airline_rating: float
    source_code: str
    source_city: str
    destination_code: str
    destination_city: str
    departure_time: str  # ISO datetime
    arrival_time: str    # ISO datetime
    duration_minutes: int
    stops: int
    layover_city: Optional[str] = None
    aircraft: str
    cabin_class: Literal["economy", "premium_economy", "business", "first"]
    base_fare: float
    tax: float
    convenience_fee: float
    total_seats: int
    available_seats: int
    refundable: bool
    meals_included: bool
    baggage_kg: int
    cabin_baggage_kg: int
    terminal_source: str
    terminal_destination: str
    tags: List[str] = []


class SearchFlightsRequest(BaseModel):
    source: str
    destination: str
    departure_date: str  # YYYY-MM-DD
    return_date: Optional[str] = None
    trip_type: Literal["one_way", "round_trip"] = "one_way"
    cabin_class: Literal["economy", "premium_economy", "business", "first"] = "economy"
    adults: int = 1
    children: int = 0
    infants: int = 0
    sort_by: Literal["cheapest", "fastest", "recommended", "earliest"] = "recommended"
    # filters
    max_price: Optional[float] = None
    min_price: Optional[float] = None
    airlines: List[str] = []
    stops: Optional[int] = None
    refundable: Optional[bool] = None
    departure_time_bucket: Optional[Literal["early_morning", "morning", "afternoon", "evening", "night"]] = None


class PriceQuoteRequest(BaseModel):
    flight_id: str
    adults: int = 1
    children: int = 0
    infants: int = 0
    coupon_code: Optional[str] = None
    use_wallet: bool = False
    user_id: Optional[str] = None


class Coupon(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    code: str
    title: str
    description: str
    discount_type: Literal["percentage", "flat"]
    discount_value: float
    max_discount: float
    min_fare: float
    category: Literal[
        "festival", "student", "military", "senior", "first_booking",
        "weekend", "flash", "bank", "promo", "loyalty"
    ]
    active: bool = True
    expires_at: Optional[str] = None
