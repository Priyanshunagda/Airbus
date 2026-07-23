"""PDF ticket generation using ReportLab."""
import io
from datetime import datetime
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
import qrcode


PRIMARY = HexColor("#1E3A8A")
ACCENT = HexColor("#EA580C")
GREY = HexColor("#71717A")
LIGHT = HexColor("#F4F4F5")
DARK = HexColor("#0A0A0A")


def _fmt_time(iso: str) -> str:
    try:
        return datetime.fromisoformat(iso).strftime("%H:%M")
    except Exception:
        return iso


def _fmt_date(iso: str) -> str:
    try:
        return datetime.fromisoformat(iso).strftime("%a, %d %b %Y")
    except Exception:
        return iso


def generate_ticket_pdf(booking: dict, flight: dict) -> bytes:
    """Return a boarding-pass-style PDF as bytes."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    W, H = A4

    # Header band
    c.setFillColor(PRIMARY)
    c.rect(0, H - 80, W, 80, fill=1, stroke=0)
    c.setFillColor(HexColor("#FFFFFF"))
    c.setFont("Helvetica-Bold", 22)
    c.drawString(30, H - 45, "SkyBook Pro")
    c.setFont("Helvetica", 10)
    c.drawString(30, H - 62, "e-Ticket / Boarding Pass")
    c.setFont("Helvetica-Bold", 14)
    c.drawRightString(W - 30, H - 45, f"PNR: {booking['pnr']}")
    c.setFont("Helvetica", 9)
    c.drawRightString(W - 30, H - 62, f"Booking: {booking['id'][:8].upper()}")

    # Passenger box
    y = H - 120
    c.setFillColor(DARK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(30, y, "PASSENGERS")
    y -= 5
    c.setStrokeColor(LIGHT)
    c.line(30, y, W - 30, y)
    y -= 15
    c.setFont("Helvetica", 10)
    for i, p in enumerate(booking["passengers"], 1):
        c.drawString(30, y, f"{i}. {p['first_name']} {p['last_name']} · {p['type'].title()} · Seat {p.get('seat', '—')} · Meal {p.get('meal', 'None')}")
        y -= 14

    # Flight card
    y -= 10
    c.setFillColor(LIGHT)
    c.roundRect(25, y - 130, W - 50, 130, 10, fill=1, stroke=0)
    c.setFillColor(DARK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, y - 20, f"{flight['airline_name']} · {flight['flight_number']}")
    c.setFillColor(GREY)
    c.setFont("Helvetica", 9)
    c.drawString(40, y - 34, f"{flight['aircraft']} · {flight['cabin_class'].replace('_', ' ').title()}")

    # Departure
    c.setFillColor(DARK)
    c.setFont("Helvetica-Bold", 28)
    c.drawString(40, y - 70, _fmt_time(flight["departure_time"]))
    c.setFont("Helvetica", 9)
    c.setFillColor(GREY)
    c.drawString(40, y - 85, f"{flight['source_code']} · {flight['source_city']}")
    c.drawString(40, y - 98, _fmt_date(flight["departure_time"]))
    c.drawString(40, y - 111, f"Terminal {flight['terminal_source']}")

    # Arrow
    c.setFillColor(PRIMARY)
    c.setFont("Helvetica-Bold", 20)
    c.drawCentredString(W / 2, y - 70, "→")
    c.setFont("Helvetica", 8)
    c.setFillColor(GREY)
    c.drawCentredString(W / 2, y - 90, f"{flight['duration_minutes'] // 60}h {flight['duration_minutes'] % 60}m")
    c.drawCentredString(W / 2, y - 102, "Non-stop" if flight["stops"] == 0 else f"{flight['stops']} stop(s)")

    # Arrival
    c.setFillColor(DARK)
    c.setFont("Helvetica-Bold", 28)
    c.drawRightString(W - 40, y - 70, _fmt_time(flight["arrival_time"]))
    c.setFont("Helvetica", 9)
    c.setFillColor(GREY)
    c.drawRightString(W - 40, y - 85, f"{flight['destination_code']} · {flight['destination_city']}")
    c.drawRightString(W - 40, y - 98, _fmt_date(flight["arrival_time"]))
    c.drawRightString(W - 40, y - 111, f"Terminal {flight['terminal_destination']}")

    # Fare breakdown + QR
    y -= 160
    c.setFillColor(DARK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(30, y, "FARE BREAKDOWN")
    y -= 5
    c.line(30, y, W - 30, y)
    y -= 15
    bd = booking.get("price_breakdown", {})
    lines = [
        ("Base fare", bd.get("base_fare", 0)),
        ("Tax", bd.get("tax", 0)),
        ("Convenience fee", bd.get("convenience_fee", 0)),
        ("GST", bd.get("gst", 0)),
        ("Auto discounts", -bd.get("auto_discount_total", 0)),
        ("Coupon discount", -bd.get("coupon_discount", 0)),
        ("Wallet used", -bd.get("wallet_used", 0)),
    ]
    c.setFont("Helvetica", 10)
    for label, amt in lines:
        c.setFillColor(GREY if amt >= 0 else HexColor("#059669"))
        c.drawString(40, y, label)
        c.drawRightString(W - 40, y, f"Rs. {amt:,.2f}")
        y -= 14
    y -= 4
    c.setStrokeColor(DARK)
    c.line(30, y, W - 30, y)
    y -= 18
    c.setFillColor(DARK)
    c.setFont("Helvetica-Bold", 12)
    c.drawString(40, y, "TOTAL PAID")
    c.drawRightString(W - 40, y, f"Rs. {bd.get('final_price', 0):,.2f}")

    # QR code
    qr = qrcode.QRCode(version=1, box_size=4, border=1)
    qr.add_data(f"SKYBOOK|{booking['pnr']}|{flight['flight_number']}|{flight['source_code']}-{flight['destination_code']}")
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    img_buf.seek(0)
    c.drawImage(ImageReader(img_buf), W - 120, 40, width=90, height=90)
    c.setFont("Helvetica", 7)
    c.setFillColor(GREY)
    c.drawRightString(W - 30, 30, "Scan at check-in")

    # Baggage note
    c.setFillColor(DARK)
    c.setFont("Helvetica", 9)
    c.drawString(30, 60, f"Baggage: {flight['baggage_kg']}kg check-in, {flight['cabin_baggage_kg']}kg cabin")
    c.drawString(30, 46, f"Refundable: {'Yes' if flight['refundable'] else 'No'}   ·   Meals: {'Included' if flight['meals_included'] else 'On request'}")
    c.setFillColor(GREY)
    c.setFont("Helvetica", 7)
    c.drawString(30, 30, f"Issued {datetime.now().strftime('%Y-%m-%d %H:%M UTC')}   ·   support@skybookpro.com")

    c.showPage()
    c.save()
    buf.seek(0)
    return buf.read()
