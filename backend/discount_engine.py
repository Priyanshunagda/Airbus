"""Discount engine for SkyBook Pro."""
from typing import Optional, List, Dict, Any
from datetime import datetime, timezone


GST_RATE = 0.05  # 5% GST on base + tax


def compute_price_breakdown(
    flight: Dict[str, Any],
    adults: int,
    children: int,
    infants: int,
    coupon: Optional[Dict[str, Any]] = None,
    wallet_balance: float = 0.0,
    use_wallet: bool = False,
) -> Dict[str, Any]:
    """Compute a full price breakdown for a flight, including discounts, GST, coupon, wallet."""
    base_fare = float(flight["base_fare"])
    tax = float(flight["tax"])
    convenience_fee = float(flight["convenience_fee"])

    # Passenger multipliers
    adult_price = base_fare
    child_price = base_fare * 0.75
    infant_price = base_fare * 0.10

    total_base = adult_price * adults + child_price * children + infant_price * infants
    total_tax = tax * (adults + children)  # infants no tax
    total_conv = convenience_fee * (adults + children + infants)

    gst = round((total_base + total_tax) * GST_RATE, 2)

    original_price = round(total_base + total_tax + total_conv + gst, 2)

    # Auto-applied offers based on flight tags
    auto_discounts: List[Dict[str, Any]] = []
    tags = flight.get("tags", [])
    if "flash_sale" in tags:
        d = round(total_base * 0.12, 2)
        auto_discounts.append({"label": "Flash Sale", "amount": d, "code": "AUTO_FLASH"})
    if "weekend_sale" in tags:
        d = round(total_base * 0.08, 2)
        auto_discounts.append({"label": "Weekend Sale", "amount": d, "code": "AUTO_WEEKEND"})

    auto_discount_total = sum(d["amount"] for d in auto_discounts)

    # Coupon
    coupon_discount = 0.0
    coupon_info: Optional[Dict[str, Any]] = None
    if coupon:
        base_after_auto = total_base - auto_discount_total
        if base_after_auto >= float(coupon.get("min_fare", 0)):
            if coupon["discount_type"] == "percentage":
                raw = base_after_auto * (float(coupon["discount_value"]) / 100.0)
            else:
                raw = float(coupon["discount_value"])
            coupon_discount = round(min(raw, float(coupon["max_discount"])), 2)
            coupon_info = {
                "code": coupon["code"],
                "title": coupon["title"],
                "amount": coupon_discount,
                "category": coupon["category"],
            }

    # Wallet
    wallet_used = 0.0
    if use_wallet and wallet_balance > 0:
        wallet_used = round(min(wallet_balance, original_price - auto_discount_total - coupon_discount), 2)

    final_price = round(original_price - auto_discount_total - coupon_discount - wallet_used, 2)
    final_price = max(final_price, 0)
    total_savings = round(auto_discount_total + coupon_discount + wallet_used, 2)

    return {
        "base_fare": round(total_base, 2),
        "tax": round(total_tax, 2),
        "convenience_fee": round(total_conv, 2),
        "gst": gst,
        "original_price": original_price,
        "auto_discounts": auto_discounts,
        "auto_discount_total": round(auto_discount_total, 2),
        "coupon": coupon_info,
        "coupon_discount": coupon_discount,
        "wallet_used": wallet_used,
        "final_price": final_price,
        "total_savings": total_savings,
        "passengers": {"adults": adults, "children": children, "infants": infants},
        "per_passenger": {
            "adult": round(adult_price + tax + convenience_fee + (adult_price + tax) * GST_RATE, 2),
            "child": round(child_price + tax + convenience_fee + (child_price + tax) * GST_RATE, 2),
            "infant": round(infant_price + convenience_fee, 2),
        },
    }
