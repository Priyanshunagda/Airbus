# SkyBook Pro

SkyBook Pro is an airline reservation and operations app. Travelers can search
flights, compare fares, manage demo bookings, and contact support. Employees
use separate workspaces to manage flight inventory, customer requests, and
account access.

The app runs in demo mode with a seeded flight schedule. A Duffel Live Mode
token enables a separate search for current airline prices and availability.

## Project objectives

- **Make flight search easy to explore.** Compare one-way and round-trip
  itineraries by date, cabin, fare, airline, and stops.
- **Give staff the tools their role needs.** Scope airline managers to their
  assigned carrier, route refunds to support, and give administrators control
  over inventory and employee access.
- **Make airline data understandable.** Show availability by cabin and route,
  display payment and refund activity from the database, and credit airport
  data and photos.
- **Keep the demo usable on its own.** Run the core app locally before
  configuring external providers for airline offers, payments, or email.

## What you can do

| Workspace | Features |
| --- | --- |
| Traveler | Flight search, seat selection, fare quotes and coupons, booking history, and support conversations |
| Airline manager | Create, edit, publish, and pause flights for one assigned airline |
| Support | Review booking conversations and decide refund requests |
| Administrator | Customize dashboard metrics, manage flights and reference data, review bookings and route coverage, and invite or suspend employees |

Employee invitations use one-time links that expire after 48 hours. Admins can
renew pending invitations and review recent account changes. Suspending an
account invalidates its active sessions.

## Run locally

You need Git, Node.js with Corepack or Yarn Classic, Python, and a running
MongoDB instance. These commands use PowerShell from the repository root.

Clone the project:

```powershell
git clone https://github.com/Priyanshunagda/Airbus.git
cd Airbus
```

Create `backend/.env` with your local settings:

```dotenv
MONGO_URL=mongodb://127.0.0.1:27017
DB_NAME=skybook_local
CORS_ORIGINS=http://127.0.0.1:3000,http://localhost:3000
JWT_SECRET=replace-with-a-long-random-secret
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-strong-local-password
```

Start the backend in one terminal. This installs the dependencies for the
local demo. The broader dependency list is in
[backend/requirements.txt](backend/requirements.txt).

```powershell
python -m venv backend/.venv
./backend/.venv/Scripts/python.exe -m pip install fastapi==0.110.1 uvicorn==0.25.0 python-dotenv motor==3.7.1 'pymongo>=4.9,<5' email-validator pyjwt bcrypt==4.1.3 tzdata reportlab 'qrcode[pil]'
./backend/.venv/Scripts/python.exe -m uvicorn server:app --app-dir backend --host 127.0.0.1 --port 8000
```

Start the frontend in a second terminal:

```powershell
cd frontend
corepack yarn install
$env:REACT_APP_BACKEND_URL = 'http://127.0.0.1:8000'
corepack yarn start
```

| Page | Local address |
| --- | --- |
| App | [127.0.0.1:3000](http://127.0.0.1:3000) |
| Admin dashboard | [127.0.0.1:3000/admin](http://127.0.0.1:3000/admin) |
| API documentation | [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) |

The backend seeds demo airports, airlines, flights, and coupons on startup.
Sign in to the admin dashboard using the email and password you set in
`backend/.env`. **Route coverage → Refresh demo schedule** extends coverage
to 14 days while preserving edited and archived listings.

## Optional integrations

- **Live airline offers.** Complete Duffel account activation, switch to Live
  Mode, and create a read-write token in
  [Duffel Access Tokens](https://dashboard.duffel.com/tokens). Save it as
  `DUFFEL_ACCESS_TOKEN=<live token>` in `backend/.env.duffel` and reload
  [Live flight offers](http://127.0.0.1:3000/flights/live). This file is read on
  each request. In deployment, set the backend environment variable instead.
  SkyBook displays quotes for comparison. The airline handles ticketing.
- **Email.** Install `resend` and configure `RESEND_API_KEY` and
  `SENDER_EMAIL` to send password reset and transactional emails.
- **Stripe checkout.** Install the `emergentintegrations` Stripe adapter and
  configure `STRIPE_API_KEY` to enable the checkout integration.

Keep provider keys, database credentials, and signing secrets in local backend
configuration or your deployment secret store. Local `.env` files are ignored by
Git.

## Repository layout and data sources

- [frontend](frontend) is the React app, built with Tailwind CSS and CRACO.
- [backend](backend) is the FastAPI service backed by MongoDB.
- [backend/tests](backend/tests) contains backend integration tests.
- [backend/data](backend/data) contains airport reference data and photo credits.
  The airport snapshot comes from [OurAirports](https://ourairports.com/data/).
  Photos link to their creators and individual licenses on
  [Wikimedia Commons](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia/en).
