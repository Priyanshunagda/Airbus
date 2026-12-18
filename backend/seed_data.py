"""Seed realistic airport, airline, flight, coupon data for SkyBook Pro."""
import random
import uuid
from math import asin, cos, radians, sin, sqrt
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any
from pymongo import UpdateOne


AIRPORTS: List[Dict[str, Any]] = [
    {"code": "DEL", "name": "Indira Gandhi International", "city": "Delhi", "country": "India"},
    {"code": "BOM", "name": "Chhatrapati Shivaji Maharaj Intl", "city": "Mumbai", "country": "India"},
    {"code": "BLR", "name": "Kempegowda International", "city": "Bengaluru", "country": "India"},
    {"code": "MAA", "name": "Chennai International", "city": "Chennai", "country": "India"},
    {"code": "HYD", "name": "Rajiv Gandhi International", "city": "Hyderabad", "country": "India"},
    {"code": "CCU", "name": "Netaji Subhash Chandra Bose Intl", "city": "Kolkata", "country": "India"},
    {"code": "GOI", "name": "Dabolim", "city": "Goa", "country": "India"},
    {"code": "COK", "name": "Cochin International", "city": "Kochi", "country": "India"},
    {"code": "AMD", "name": "Sardar Vallabhbhai Patel Intl", "city": "Ahmedabad", "country": "India"},
    {"code": "PNQ", "name": "Pune International", "city": "Pune", "country": "India"},
    {"code": "JAI", "name": "Jaipur International", "city": "Jaipur", "country": "India"},
    {"code": "LKO", "name": "Chaudhary Charan Singh Intl", "city": "Lucknow", "country": "India"},
    {"code": "IXC", "name": "Chandigarh International", "city": "Chandigarh", "country": "India"},
    {"code": "IXR", "name": "Birsa Munda", "city": "Ranchi", "country": "India"},
    {"code": "PAT", "name": "Jay Prakash Narayan Intl", "city": "Patna", "country": "India"},
    {"code": "GAU", "name": "Lokpriya Gopinath Bordoloi Intl", "city": "Guwahati", "country": "India"},
    {"code": "TRV", "name": "Trivandrum International", "city": "Thiruvananthapuram", "country": "India"},
    {"code": "SXR", "name": "Srinagar International", "city": "Srinagar", "country": "India"},
    {"code": "IXB", "name": "Bagdogra", "city": "Siliguri", "country": "India"},
    {"code": "VNS", "name": "Lal Bahadur Shastri Intl", "city": "Varanasi", "country": "India"},
    {"code": "DXB", "name": "Dubai International", "city": "Dubai", "country": "UAE"},
    {"code": "AUH", "name": "Abu Dhabi International", "city": "Abu Dhabi", "country": "UAE"},
    {"code": "DOH", "name": "Hamad International", "city": "Doha", "country": "Qatar"},
    {"code": "SIN", "name": "Singapore Changi", "city": "Singapore", "country": "Singapore"},
    {"code": "BKK", "name": "Suvarnabhumi", "city": "Bangkok", "country": "Thailand"},
    {"code": "KUL", "name": "Kuala Lumpur International", "city": "Kuala Lumpur", "country": "Malaysia"},
    {"code": "HKG", "name": "Hong Kong International", "city": "Hong Kong", "country": "China"},
    {"code": "LHR", "name": "London Heathrow", "city": "London", "country": "UK"},
    {"code": "CDG", "name": "Charles de Gaulle", "city": "Paris", "country": "France"},
    {"code": "FRA", "name": "Frankfurt am Main", "city": "Frankfurt", "country": "Germany"},
    {"code": "AMS", "name": "Amsterdam Schiphol", "city": "Amsterdam", "country": "Netherlands"},
    {"code": "ZRH", "name": "Zurich Airport", "city": "Zurich", "country": "Switzerland"},
    {"code": "JFK", "name": "John F. Kennedy Intl", "city": "New York", "country": "USA"},
    {"code": "LAX", "name": "Los Angeles Intl", "city": "Los Angeles", "country": "USA"},
    {"code": "SFO", "name": "San Francisco Intl", "city": "San Francisco", "country": "USA"},
    {"code": "ORD", "name": "O'Hare International", "city": "Chicago", "country": "USA"},
    {"code": "YYZ", "name": "Toronto Pearson", "city": "Toronto", "country": "Canada"},
    {"code": "SYD", "name": "Sydney Kingsford Smith", "city": "Sydney", "country": "Australia"},
    {"code": "NRT", "name": "Narita International", "city": "Tokyo", "country": "Japan"},
    {"code": "ICN", "name": "Incheon International", "city": "Seoul", "country": "South Korea"},
]


AIRLINES: List[Dict[str, Any]] = [
    {"code": "AI", "name": "Air India", "color": "#E60000", "rating": 4.1},
    {"code": "6E", "name": "IndiGo", "color": "#1B3A73", "rating": 4.3},
    {"code": "UK", "name": "Vistara", "color": "#4B286D", "rating": 4.6},
    {"code": "SG", "name": "SpiceJet", "color": "#B7202E", "rating": 3.9},
    {"code": "G8", "name": "Go First", "color": "#7A2C8A", "rating": 3.8},
    {"code": "IX", "name": "Air India Express", "color": "#F58220", "rating": 4.0},
    {"code": "QP", "name": "Akasa Air", "color": "#F16A2A", "rating": 4.2},
    {"code": "EK", "name": "Emirates", "color": "#D71A21", "rating": 4.7},
    {"code": "QR", "name": "Qatar Airways", "color": "#5C0632", "rating": 4.8},
    {"code": "EY", "name": "Etihad Airways", "color": "#BA9765", "rating": 4.5},
    {"code": "SQ", "name": "Singapore Airlines", "color": "#F99F1C", "rating": 4.8},
    {"code": "TG", "name": "Thai Airways", "color": "#4B0082", "rating": 4.3},
    {"code": "BA", "name": "British Airways", "color": "#075AAA", "rating": 4.4},
    {"code": "LH", "name": "Lufthansa", "color": "#05164D", "rating": 4.4},
    {"code": "AF", "name": "Air France", "color": "#002157", "rating": 4.3},
]


COUPONS: List[Dict[str, Any]] = [
    {"code": "WELCOME500", "title": "First Booking Discount", "description": "Flat ₹500 off on your first booking", "discount_type": "flat", "discount_value": 500, "max_discount": 500, "min_fare": 2000, "category": "first_booking", "active": True},
    {"code": "STUDENT10", "title": "Student Special", "description": "10% off for verified students", "discount_type": "percentage", "discount_value": 10, "max_discount": 1500, "min_fare": 3000, "category": "student", "active": True},
    {"code": "MILITARY15", "title": "Defence Personnel Fare", "description": "15% off for Armed Forces", "discount_type": "percentage", "discount_value": 15, "max_discount": 2500, "min_fare": 3000, "category": "military", "active": True},
    {"code": "SENIOR8", "title": "Senior Citizen Fare", "description": "8% off for 60+ passengers", "discount_type": "percentage", "discount_value": 8, "max_discount": 1200, "min_fare": 2500, "category": "senior", "active": True},
    {"code": "WEEKEND20", "title": "Weekend Sale", "description": "20% off on weekend departures", "discount_type": "percentage", "discount_value": 20, "max_discount": 3000, "min_fare": 4000, "category": "weekend", "active": True},
    {"code": "FLASH999", "title": "Flash Sale", "description": "Flat ₹999 off — limited time", "discount_type": "flat", "discount_value": 999, "max_discount": 999, "min_fare": 5000, "category": "flash", "active": True},
    {"code": "HDFCFEST", "title": "HDFC Bank Offer", "description": "12% off on HDFC credit cards", "discount_type": "percentage", "discount_value": 12, "max_discount": 2000, "min_fare": 3500, "category": "bank", "active": True},
    {"code": "LOYAL25", "title": "Loyalty Reward", "description": "25% off for Platinum members", "discount_type": "percentage", "discount_value": 25, "max_discount": 4000, "min_fare": 6000, "category": "loyalty", "active": True},
    {"code": "DIWALI777", "title": "Diwali Festival Offer", "description": "Flat ₹777 off — celebrate the festival", "discount_type": "flat", "discount_value": 777, "max_discount": 777, "min_fare": 3000, "category": "festival", "active": True},
    {"code": "SKYPROMO", "title": "SkyBook Pro Promo", "description": "18% off across all routes", "discount_type": "percentage", "discount_value": 18, "max_discount": 2500, "min_fare": 3500, "category": "promo", "active": True},
]


AIRCRAFT_TYPES = [
    "Airbus A320neo", "Airbus A321", "Airbus A330-300", "Airbus A350-900",
    "Boeing 737 MAX 8", "Boeing 737-800", "Boeing 777-300ER", "Boeing 787-9 Dreamliner",
    "ATR 72-600",
]

CABIN_CLASSES = ["economy", "premium_economy", "business", "first"]
TERMINALS = ["T1", "T2", "T3", "T4"]


def _distance(left, right):
    lat1, lat2 = radians(left["latitude"]), radians(right["latitude"])
    delta_lon = radians(left["longitude"] - right["longitude"])
    haversine = sin((lat1 - lat2) / 2) ** 2 + cos(lat1) * cos(lat2) * sin(delta_lon / 2) ** 2
    return 12742 * asin(sqrt(min(haversine, 1)))


async def seed_destination_coverage(db, airport_reference: dict) -> int:
    """Add a rolling two-week demo schedule. Existing flight edits are preserved."""
    airports = {airport["code"]: airport async for airport in db.airports.find({"code": {"$in": list(airport_reference)}})}
    airlines = {airline["code"]: airline async for airline in db.airlines.find({"code": {"$in": ["AI", "EK", "SQ", "BA", "AF"]}})}
    if not airlines:
        return 0
    routes = set()
    for code, airport in airports.items():
        other_codes = [other for other in airports if other != code]
        for domestic in (True, False):
            candidates = [other for other in other_codes if (airports[other]["country"] == airport["country"]) == domestic]
            if not domestic:
                hubs = [other for other in candidates if other in {"DEL", "DXB", "SIN", "LHR", "JFK", "CDG"}]
                candidates = hubs or candidates
            if candidates:
                nearest = min(candidates, key=lambda other: _distance(airport_reference[code], airport_reference[other]))
                routes.update({(code, nearest), (nearest, code)})

    midnight = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    hubs = {"DEL": "AI", "DXB": "EK", "SIN": "SQ", "LHR": "BA", "CDG": "AF"}
    seats_and_fare = {"economy": (144, 1), "premium_economy": (32, 1.5), "business": (20, 2.4), "first": (6, 3.5)}
    inserted = 0
    operations = []
    for source, destination in sorted(routes):
        airline = airlines.get(hubs.get(source)) or airlines.get(hubs.get(destination)) or airlines[sorted(airlines)[0]]
        distance = _distance(airport_reference[source], airport_reference[destination])
        duration = max(45, round(35 + distance / 13))
        route_key = uuid.uuid5(uuid.NAMESPACE_URL, f"skybook/demo/{source}/{destination}").int
        for day in range(14):
            departure = midnight + timedelta(days=day, hours=5 + route_key % 15)
            arrival = departure + timedelta(minutes=duration)
            for cabin, (seats, multiplier) in seats_and_fare.items():
                flight_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"skybook/demo/{source}/{destination}/{departure.date()}/{cabin}"))
                fare = round((1300 + distance * 4.5) * multiplier, 2)
                doc = {
                    "id": flight_id, "source_code": source, "destination_code": destination,
                    "source_city": airports[source]["city"], "destination_city": airports[destination]["city"],
                    "airline_id": airline["id"], "airline_code": airline["code"], "airline_name": airline["name"],
                    "airline_color": airline["color"], "airline_rating": airline.get("rating", 4),
                    "flight_number": f"{airline['code']}-{1000 + route_key % 9000}", "cabin_class": cabin,
                    "departure_time": departure.isoformat(), "arrival_time": arrival.isoformat(), "duration_minutes": duration,
                    "aircraft": "Boeing 787-9" if distance > 3000 else "Airbus A320neo", "stops": 0, "layover_city": None,
                    "base_fare": fare, "tax": round(fare * 0.08 + 250, 2), "convenience_fee": 150,
                    "total_seats": seats, "available_seats": seats, "refundable": cabin != "economy",
                    "meals_included": cabin != "economy", "baggage_kg": 15, "cabin_baggage_kg": 7,
                    "terminal_source": "T1", "terminal_destination": "T1", "tags": [],
                    "active": True, "inventory_source": "demo",
                }
                operations.append(UpdateOne({"id": flight_id}, {"$setOnInsert": doc}, upsert=True))
                if len(operations) == 500:
                    inserted += (await db.flights.bulk_write(operations, ordered=False)).upserted_count
                    operations.clear()
    if operations:
        inserted += (await db.flights.bulk_write(operations, ordered=False)).upserted_count
    return inserted


def _duration_minutes(src_code: str, dst_code: str) -> int:
    """Approximate durations for routes."""
    international_hubs = {"DXB", "AUH", "DOH", "SIN", "BKK", "KUL", "HKG", "LHR", "CDG", "FRA", "AMS", "ZRH", "JFK", "LAX", "SFO", "ORD", "YYZ", "SYD", "NRT", "ICN"}
    if src_code in international_hubs or dst_code in international_hubs:
        return random.randint(240, 900)  # 4–15 hours
    return random.randint(75, 210)  # 1h15m – 3h30m domestic


def _random_flight(airlines, airports, day_offset: int) -> Dict[str, Any]:
    src, dst = random.sample(airports, 2)
    airline = random.choice(airlines)
    cabin = random.choices(CABIN_CLASSES, weights=[70, 15, 12, 3])[0]

    hour = random.randint(0, 23)
    minute = random.choice([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55])
    base_date = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=day_offset)
    departure = base_date + timedelta(hours=hour, minutes=minute)
    duration = _duration_minutes(src["code"], dst["code"])
    arrival = departure + timedelta(minutes=duration)

    stops = random.choices([0, 1, 2], weights=[70, 25, 5])[0]
    layover_city = None
    if stops >= 1:
        possible = [a for a in airports if a["code"] not in (src["code"], dst["code"])]
        layover_city = random.choice(possible)["city"]

    # Base fare depends on cabin + duration
    fare_multipliers = {"economy": 1.0, "premium_economy": 1.6, "business": 3.2, "first": 5.5}
    base_fare_raw = 800 + duration * 22 * fare_multipliers[cabin]
    base_fare = round(base_fare_raw + random.randint(-500, 800), 2)
    tax = round(base_fare * 0.08 + 250, 2)
    convenience_fee = round(random.uniform(100, 300), 2)

    total_seats = {"economy": 180, "premium_economy": 40, "business": 24, "first": 8}[cabin]
    available = random.randint(3, total_seats)

    tags: List[str] = []
    if available <= 8:
        tags.append("limited_seats")
    if departure.weekday() in (5, 6):  # sat/sun
        tags.append("weekend_sale")
    if random.random() < 0.10:
        tags.append("flash_sale")
    if random.random() < 0.20:
        tags.append("recommended")

    flight_num = f"{airline['code']}-{random.randint(100, 9999)}"

    return {
        "id": str(uuid.uuid4()),
        "flight_number": flight_num,
        "airline_id": airline["id"],
        "airline_code": airline["code"],
        "airline_name": airline["name"],
        "airline_color": airline["color"],
        "airline_rating": airline["rating"],
        "source_code": src["code"],
        "source_city": src["city"],
        "destination_code": dst["code"],
        "destination_city": dst["city"],
        "departure_time": departure.isoformat(),
        "arrival_time": arrival.isoformat(),
        "duration_minutes": duration,
        "stops": stops,
        "layover_city": layover_city,
        "aircraft": random.choice(AIRCRAFT_TYPES),
        "cabin_class": cabin,
        "base_fare": base_fare,
        "tax": tax,
        "convenience_fee": convenience_fee,
        "total_seats": total_seats,
        "available_seats": available,
        "refundable": random.random() < 0.55,
        "meals_included": cabin != "economy" or random.random() < 0.4,
        "baggage_kg": {"economy": 15, "premium_economy": 25, "business": 40, "first": 50}[cabin],
        "cabin_baggage_kg": 7,
        "terminal_source": random.choice(TERMINALS),
        "terminal_destination": random.choice(TERMINALS),
        "tags": tags,
    }


async def seed_all(db, force: bool = False) -> Dict[str, int]:
    """Seed airports, airlines, coupons, and 500+ flights across 14 days."""
    result = {"airports": 0, "airlines": 0, "coupons": 0, "flights": 0}

    if force:
        await db.airports.delete_many({})
        await db.airlines.delete_many({})
        await db.coupons.delete_many({})
        await db.flights.delete_many({})

    existing_airports = await db.airports.count_documents({})
    if existing_airports == 0:
        docs = [{"id": str(uuid.uuid4()), **a} for a in AIRPORTS]
        await db.airports.insert_many(docs)
        result["airports"] = len(docs)

    existing_airlines = await db.airlines.count_documents({})
    airlines_docs: List[Dict[str, Any]]
    if existing_airlines == 0:
        airlines_docs = [{"id": str(uuid.uuid4()), "logo": a["code"], **a} for a in AIRLINES]
        await db.airlines.insert_many(airlines_docs)
        result["airlines"] = len(airlines_docs)
    else:
        airlines_docs = await db.airlines.find({}, {"_id": 0}).to_list(1000)

    existing_coupons = await db.coupons.count_documents({})
    if existing_coupons == 0:
        docs = [{"id": str(uuid.uuid4()), **c} for c in COUPONS]
        await db.coupons.insert_many(docs)
        result["coupons"] = len(docs)

    existing_flights = await db.flights.count_documents({})
    if existing_flights < 500:
        airports_docs = await db.airports.find({}, {"_id": 0}).to_list(1000)
        random.seed(42)
        # Ensure heavy coverage on domestic hubs for demo searches
        flights: List[Dict[str, Any]] = []
        for day in range(0, 14):
            for _ in range(40):
                flights.append(_random_flight(airlines_docs, airports_docs, day))
        # ensure DEL<->BOM has plenty of listings for demo (reuse full airport list for layover picks)
        del_ap = next(a for a in airports_docs if a["code"] == "DEL")
        bom_ap = next(a for a in airports_docs if a["code"] == "BOM")
        for day in range(0, 14):
            for _ in range(6):
                f = _random_flight(airlines_docs, airports_docs, day)
                # override src/dst pair to DEL<->BOM
                if random.random() < 0.5:
                    f["source_code"], f["source_city"] = del_ap["code"], del_ap["city"]
                    f["destination_code"], f["destination_city"] = bom_ap["code"], bom_ap["city"]
                else:
                    f["source_code"], f["source_city"] = bom_ap["code"], bom_ap["city"]
                    f["destination_code"], f["destination_city"] = del_ap["code"], del_ap["city"]
                flights.append(f)
        await db.flights.insert_many(flights)
        result["flights"] = len(flights)

    return result
