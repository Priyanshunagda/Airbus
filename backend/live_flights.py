"""Search airline offers through Duffel without creating orders."""
import asyncio
import json
import os
from datetime import date
from pathlib import Path
from typing import Annotated, Literal
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import HTTPException
from dotenv import dotenv_values
from pydantic import BaseModel, Field, StringConstraints

AirportCode = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z]{3}$")]
PassengerAge = Annotated[int, Field(ge=0, le=17)]
LOCAL_TOKEN_FILE = Path(__file__).with_name(".env.duffel")


class LiveFlightSearch(BaseModel):
    origin: AirportCode
    destination: AirportCode
    departure: date
    return_date: date | None = None
    cabin: Literal["economy", "premium_economy", "business", "first"]
    adults: int = Field(default=1, ge=1, le=9)
    child_ages: list[PassengerAge] = Field(default_factory=list, max_length=8)
    max_connections: int = Field(default=1, ge=0, le=2)


def _access_token() -> str:
    token = os.environ.get("DUFFEL_ACCESS_TOKEN", "").strip()
    if not token and LOCAL_TOKEN_FILE.is_file():
        token = (dotenv_values(LOCAL_TOKEN_FILE, interpolate=False).get("DUFFEL_ACCESS_TOKEN") or "").strip()
    return token


def configured() -> bool:
    token = _access_token()
    return bool(token and not token.startswith("duffel_test_"))


def _fetch_offers(token: str, data: dict) -> dict:
    request = Request(
        "https://api.duffel.com/air/offer_requests?return_offers=true&supplier_timeout=12000",
        data=json.dumps({"data": data}).encode(),
        headers={"Authorization": f"Bearer {token}", "Duffel-Version": "v2",
                 "Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=18) as response:
        return json.load(response)["data"]


def _offer_summary(offer: dict) -> dict:
    return {
        "id": offer["id"],
        "total_amount": offer["total_amount"],
        "currency": offer["total_currency"],
        "expires_at": offer["expires_at"],
        "itineraries": [[{
            "origin": segment["origin"]["iata_code"],
            "destination": segment["destination"]["iata_code"],
            "departure": segment["departing_at"],
            "arrival": segment["arriving_at"],
            "operating_carrier": segment["operating_carrier"]["name"],
            "flight_number": segment["marketing_carrier"]["iata_code"] + segment["marketing_carrier_flight_number"],
        } for segment in flight_slice["segments"]] for flight_slice in offer["slices"]],
    }


async def search_live(payload: LiveFlightSearch, available_codes: set[str]) -> list[dict]:
    token = _access_token()
    if not token or token.startswith("duffel_test_"):
        raise HTTPException(503, "Live flight search isn’t configured.")
    if payload.origin == payload.destination or not {payload.origin, payload.destination} <= available_codes:
        raise HTTPException(400, "Choose two different airports in the directory.")
    if payload.departure < date.today() or (payload.return_date and payload.return_date < payload.departure):
        raise HTTPException(400, "Choose valid travel dates.")
    if payload.adults + len(payload.child_ages) > 9:
        raise HTTPException(400, "Search for up to nine travelers at a time.")
    if sum(age < 2 for age in payload.child_ages) > payload.adults:
        raise HTTPException(400, "Include at least one adult for each infant.")

    slices = [{"origin": payload.origin, "destination": payload.destination, "departure_date": payload.departure.isoformat()}]
    if payload.return_date:
        slices.append({"origin": payload.destination, "destination": payload.origin, "departure_date": payload.return_date.isoformat()})
    data = {
        "slices": slices,
        "passengers": [{"type": "adult"} for _ in range(payload.adults)] + [{"age": age} for age in payload.child_ages],
        "cabin_class": payload.cabin,
        "max_connections": payload.max_connections,
    }
    try:
        response = await asyncio.to_thread(_fetch_offers, token, data)
        if response.get("live_mode") is not True:
            raise HTTPException(503, "A live provider token is required for live flight search.")
        return [_offer_summary(offer) for offer in response.get("offers", [])[:50]]
    except HTTPError as error:
        if error.code in (401, 403):
            raise HTTPException(503, "Duffel rejected the access token. Ask an administrator to check its live mode and permissions.")
        if error.code == 429:
            raise HTTPException(429, "The airline provider is busy. Try again shortly.")
        if error.code == 422:
            raise HTTPException(422, "The airline provider couldn’t quote this trip. Check the dates and travelers.")
        raise HTTPException(502, "Airline offers are temporarily unavailable.")
    except (URLError, TimeoutError, KeyError, ValueError):
        raise HTTPException(502, "Airline offers are temporarily unavailable.")
