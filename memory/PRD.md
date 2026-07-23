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
