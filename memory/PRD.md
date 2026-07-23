# SkyBook Pro — Enterprise Airline Reservation Platform

## Original Problem Statement
Build a production-ready airline reservation platform (like MakeMyTrip / Google Flights) with modules: Auth (Customer, Admin, Airline Manager, Support roles), Airline / Airport / Flight / Coupon management, Search + Filter + Sort, Discount Engine, Booking flow, Payments, Refunds, Notifications, CMS, Admin analytics. Original spec asked Node/Express + Postgres + Prisma; adapted to Emergent stack (FastAPI + MongoDB + React) per user approval.

## Architecture
- **Backend**: FastAPI (async) + Motor (MongoDB) + PyJWT + bcrypt
- **Frontend**: React 19 + React Router 7 + TailwindCSS + Shadcn UI + Framer Motion + Recharts
- **Auth**: JWT (access 24h + refresh 7d), Bearer header + httpOnly cookies, RBAC via `require_roles`
- **Persistence**: MongoDB collections — users, airports, airlines, flights, coupons, password_reset_otps, login_attempts

## User Personas
1. **Customer** — books flights, uses wallet + coupons
2. **Admin** — manages all data, sees revenue/analytics
3. **Airline Manager** — analytics + flight management (Phase 2)
4. **Support Executive** — refunds + tickets (Phase 2)

## Core Requirements (static)
- 40 airports (domestic + international), 15 airlines, 500+ flights, 10 coupons — seeded
- Dynamic pricing with cabin multipliers (economy → first)
- Discount engine: auto-applied tags (flash, weekend) + coupon + wallet + GST
- Dark + light mode with luxury Swiss Tech palette
- All interactive UI elements have `data-testid`

## Phase 1 — DONE (2026-07-23)
- ✅ Project architecture, folder structure, `.env` setup
- ✅ MongoDB schema with unique indexes on email/code/id
- ✅ JWT auth: register / login / logout / me / refresh / forgot-password (mock OTP) / verify-otp
- ✅ Role-based access control (`require_roles` dependency)
- ✅ Admin & demo customer seeded on startup
- ✅ 40 airports, 15 airlines, 644 flights, 10 coupons seeded
- ✅ Flight search API with sort (recommended/cheapest/fastest/earliest) + filters (airlines, stops, refundable, price, departure-time bucket)
- ✅ Price quote API with full breakdown (base, tax, GST, convenience, auto-discounts, coupon, wallet, total_savings)
- ✅ Admin analytics API: KPIs, sales_graph (14 days), top_routes, top_airlines
- ✅ Frontend: Landing (hero + search widget + offers), Login, Register, ForgotPassword, FlightResults (filters + sort + results), CustomerDashboard, AdminDashboard (KPIs + revenue chart + refunds chart + top routes/airlines), Coupons showcase
- ✅ Theme toggle (dark/light) persisted in localStorage
- ✅ 29/29 backend tests passing; all frontend flows verified

## Prioritized Backlog

### P0 — Next iteration (Phase 2)
- Full **Booking flow**: seat selection, meal, extra baggage, passenger details
- **Payment** integration (Stripe test mode)
- **PDF ticket** generation + email delivery (real, via Resend/SendGrid)
- **Booking history** + cancellation + refund request flow

### P1
- Real email OTP (replace mock)
- Admin CRUD screens for flights / airlines / airports / coupons / users
- Support Executive workspace for refund tickets
- Multi-city search
- Round-trip results with paired outbound + return
- Wallet transactions ledger

### P2
- Loyalty tier system + points
- Fare calendar (prices per day)
- Push notifications
- CMS for marketing pages / offers management
- CSV export of bookings & revenue
- Rate limiting via slowapi + Redis
- Swagger doc polishing + Postman collection export

## Test Credentials
See `/app/memory/test_credentials.md` — admin@skybookpro.com / Admin@123 & customer@skybookpro.com / Customer@123.

## Phase 2 — DONE (2026-07-23)
- ✅ **Booking Flow** (4-step): passenger details, seat selection (dynamic seat-map per flight), meal & extra baggage, review with coupon apply, wallet toggle, price summary
- ✅ **Stripe Checkout** (test mode via emergentintegrations shared key) → session creation, redirect, webhook `/api/webhook/stripe`, status polling `/api/payments/status/{session_id}`, wallet-only shortcut
- ✅ **PDF Ticket** (ReportLab): boarding-pass layout with airline colors, QR code (PNR + route), fare breakdown, baggage, meals — download via `/api/bookings/{id}/ticket`
- ✅ **Round-trip Results**: two-column side-by-side outbound + return picker, sticky combined-price bar with Continue CTA; passes both flight_ids to booking flow
- ✅ **Admin Data Manager** (`/admin/manage`): tabbed UI with Flights (edit fare/seats, pause, delete), Airlines (CRUD), Airports (CRUD), Coupons (CRUD + toggle active)
- ✅ **Customer Dashboard** upgraded: real bookings list, cancel booking (85% refund to wallet for paid bookings), download ticket PDF
- ✅ **Seatmap API** with per-flight deterministic occupied seats + premium row pricing
- ✅ **Mocked email** delivery — logs server-side, user downloads PDF in-app
- ✅ 26/26 backend tests passing; all frontend flows verified

## Prioritized Backlog (updated)

### P0 — Next iteration (Phase 3)
- Real email delivery (Resend/SendGrid) with PDF attachment
- Refund/support workflow — Support Executive workspace to process refund tickets
- Fare calendar (30-day price grid per route)
- Real-time seat lock (Redis) to prevent race conditions

### P1
- Multi-city flight search + itinerary building
- Loyalty tier + points earn/redeem
- Push notifications (SSE / WebSocket) for price drops on favorite routes
- Bank offer stacking with coupon
- CSV export of bookings & revenue for admin

### P2
- Fare rules per airline (baggage tiers, cabin-based cancellation fees)
- CMS for marketing pages / offer landing pages
- Playwright E2E automation suite in /app/automation
- Postman collection export
- Redis-backed rate limiting on public endpoints

## Phase 3 — DONE (2026-07-23)
- ✅ **Real Email via Resend** — `email_service.py` sends booking confirmation with PDF attachment; gracefully MOCKED when `RESEND_API_KEY` missing (returns `{delivered:false, mocked:true}` and logs). Email delivery status persisted on booking.
- ✅ **Seat Lock (10-min MongoDB TTL)** — `POST/GET/DELETE /api/seat-locks`; conflict returns 409; idempotent same-session upsert; auto-purge via app-side cleanup + Mongo TTL index. Countdown timer shown in BookingFlow.
- ✅ **Support Workspace** (`/support`) — role-gated dashboard for `support` + `admin`. KPIs (pending/approved/rejected/total refunded), tabs, refund detail dialog with amount adjust + note + message thread. Approve credits customer wallet & cancels booking. Server-side cap prevents over-crediting (approved_amount ≤ paid amount).
- ✅ **Refund Request Flow** — customer submits from dashboard, badge shows status. Approve/reject sends notification email (mocked or real via Resend). 
- ✅ Seeded support user: `support@skybookpro.com / Support@123`
- ✅ 21/21 backend tests pass; all frontend flows verified

## Prioritized Backlog (updated)

### P0 — Next iteration (Phase 4)
- Provide RESEND_API_KEY → real email delivery live
- Fare calendar (30-day price grid per route)
- Multi-city flight search + itinerary

### P1
- Loyalty tier + points earn/redeem
- Push notifications for price drops on favorite routes
- Bank offer stacking with coupon
- CSV export of bookings & revenue for admin

### P2
- Playwright E2E automation suite
- Redis rate limiting
- Fare rules per airline (baggage tiers, cancellation policy per fare class)
- CMS for marketing / offer landing pages
