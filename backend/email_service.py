"""Email service — Resend integration with graceful mock fallback."""
import os
import base64
import asyncio
import logging
from typing import Optional

logger = logging.getLogger("skybook.email")

_HTML_TEMPLATE = """
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#0a0a0a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 0">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.06)">
        <tr>
          <td style="background:#1E3A8A;padding:24px 32px;color:#fff">
            <div style="font-size:22px;font-weight:800;letter-spacing:-.02em">SkyBook Pro</div>
            <div style="font-size:12px;opacity:.85;margin-top:2px">Your journey is confirmed</div>
          </td>
        </tr>
        <tr>
          <td style="padding:32px">
            <h1 style="margin:0;font-size:24px;font-weight:800;letter-spacing:-.02em">Booking confirmed — PNR {PNR}</h1>
            <p style="color:#71717a;margin:8px 0 24px;font-size:14px">Hi {NAME}, your flight is booked. Boarding pass is attached as a PDF.</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;border-radius:12px;padding:16px">
              <tr>
                <td style="padding:8px 0">
                  <div style="font-size:11px;color:#71717a;text-transform:uppercase;letter-spacing:.1em">Route</div>
                  <div style="font-size:18px;font-weight:800">{SRC} → {DST}</div>
                  <div style="font-size:13px;color:#71717a;margin-top:2px">{FLIGHT_NO} · {DEPARTURE}</div>
                </td>
                <td align="right" style="padding:8px 0">
                  <div style="font-size:11px;color:#71717a;text-transform:uppercase;letter-spacing:.1em">Total paid</div>
                  <div style="font-size:20px;font-weight:800;color:#1E3A8A">₹{TOTAL}</div>
                  <div style="font-size:12px;color:#059669;font-weight:600">Saved ₹{SAVINGS}</div>
                </td>
              </tr>
            </table>
            <p style="margin:24px 0 8px;font-size:14px;color:#0a0a0a">{PASSENGER_COUNT} passenger(s):</p>
            <p style="margin:0 0 24px;font-size:13px;color:#71717a">{PASSENGERS}</p>
            <a href="{FRONTEND_URL}/dashboard" style="display:inline-block;background:#EA580C;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600;font-size:14px">View my booking</a>
            <p style="margin:24px 0 0;font-size:12px;color:#a1a1aa">Safe travels — the SkyBook Pro team</p>
          </td>
        </tr>
        <tr><td style="padding:16px 32px;border-top:1px solid #e4e4e7;background:#fafafa;font-size:11px;color:#a1a1aa">
          Need help? Reply to this email or contact support@skybookpro.com
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
"""


def _render_ticket_html(booking: dict, flight: dict) -> str:
    passenger_names = ", ".join(f"{p['first_name']} {p['last_name']}" for p in booking["passengers"])
    return (
        _HTML_TEMPLATE
        .replace("{PNR}", booking["pnr"])
        .replace("{NAME}", (booking["passengers"][0]["first_name"] if booking["passengers"] else "Traveler"))
        .replace("{SRC}", flight["source_code"])
        .replace("{DST}", flight["destination_code"])
        .replace("{FLIGHT_NO}", flight["flight_number"])
        .replace("{DEPARTURE}", flight["departure_time"][:16].replace("T", " "))
        .replace("{TOTAL}", f"{booking['price_breakdown'].get('final_price', 0):,.2f}")
        .replace("{SAVINGS}", f"{booking['price_breakdown'].get('total_savings', 0):,.2f}")
        .replace("{PASSENGER_COUNT}", str(len(booking["passengers"])))
        .replace("{PASSENGERS}", passenger_names)
        .replace("{FRONTEND_URL}", os.environ.get("FRONTEND_URL", "https://skybookpro.com"))
    )


def _is_enabled() -> bool:
    key = os.environ.get("RESEND_API_KEY", "").strip()
    return bool(key and key.startswith("re_"))


async def send_booking_confirmation(booking: dict, flight: dict, pdf_bytes: Optional[bytes]) -> dict:
    """Send confirmation email with PDF attachment. Falls back to mock if RESEND_API_KEY missing."""
    to_email = booking["contact_email"]
    subject = f"Your SkyBook Pro ticket — {flight['source_code']} → {flight['destination_code']} · PNR {booking['pnr']}"
    html = _render_ticket_html(booking, flight)

    if not _is_enabled():
        logger.info(f"[MOCK EMAIL] would send booking confirmation to {to_email} (PNR {booking['pnr']}). Set RESEND_API_KEY to enable real delivery.")
        return {"delivered": False, "mocked": True, "recipient": to_email}

    import resend
    resend.api_key = os.environ["RESEND_API_KEY"]
    sender = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")

    params = {
        "from": sender,
        "to": [to_email],
        "subject": subject,
        "html": html,
    }
    if pdf_bytes:
        params["attachments"] = [{
            "filename": f"SkyBook_{booking['pnr']}.pdf",
            "content": base64.b64encode(pdf_bytes).decode("utf-8"),
        }]

    try:
        result = await asyncio.to_thread(resend.Emails.send, params)
        email_id = result.get("id") if isinstance(result, dict) else None
        logger.info(f"[EMAIL SENT] {to_email} · PNR {booking['pnr']} · id={email_id}")
        return {"delivered": True, "mocked": False, "recipient": to_email, "email_id": email_id}
    except Exception as e:
        logger.exception(f"Resend send failed: {e}")
        return {"delivered": False, "mocked": False, "recipient": to_email, "error": str(e)[:200]}


async def send_support_message(to_email: str, subject: str, body: str) -> dict:
    """Generic support-message email."""
    html = f"""
    <div style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#0a0a0a;padding:24px;max-width:600px;margin:0 auto">
      <div style="background:#1E3A8A;color:#fff;padding:16px 24px;border-radius:12px 12px 0 0;font-weight:800">SkyBook Pro Support</div>
      <div style="border:1px solid #e4e4e7;border-top:0;padding:24px;border-radius:0 0 12px 12px">
        <h2 style="margin:0 0 12px;font-size:18px">{subject}</h2>
        <p style="color:#3f3f46;font-size:14px;white-space:pre-line">{body}</p>
      </div>
    </div>
    """
    if not _is_enabled():
        logger.info(f"[MOCK EMAIL] would send support message to {to_email}: {subject}")
        return {"delivered": False, "mocked": True}
    import resend
    resend.api_key = os.environ["RESEND_API_KEY"]
    sender = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
    try:
        result = await asyncio.to_thread(resend.Emails.send, {
            "from": sender, "to": [to_email], "subject": subject, "html": html,
        })
        return {"delivered": True, "mocked": False, "email_id": result.get("id") if isinstance(result, dict) else None}
    except Exception as e:
        logger.exception("Resend support send failed")
        return {"delivered": False, "mocked": False, "error": str(e)[:200]}
