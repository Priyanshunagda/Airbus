import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, Building2, MapPin, Search, TicketPercent } from "lucide-react";
import Navbar from "@/components/Navbar";
import FlightSearchWidget from "@/components/FlightSearchWidget";
import api from "@/lib/api";

const HERO_IMAGE = "https://images.unsplash.com/photo-1499063078284-f78f7d89616a?auto=format&fit=crop&w=1920&q=85";
const FEATURED_AIRPORTS = ["DEL", "BOM", "SIN", "DXB", "LHR", "JFK"];

function AirportPhoto({ airport }) {
  const [unavailable, setUnavailable] = useState(false);
  const photo = airport.photo;
  if (!photo || unavailable) {
    return <div className="flex h-32 items-center justify-center gap-2 bg-muted text-sm text-muted-foreground">
      <Building2 aria-hidden="true" className="h-5 w-5" /> Photo unavailable
    </div>;
  }
  return (
    <figure>
      <img src={photo.url} alt={airport.reference?.official_name || airport.name} loading="lazy" decoding="async"
        referrerPolicy="no-referrer" className="h-36 w-full object-cover" onError={() => setUnavailable(true)} />
      <figcaption className="px-4 pt-2 text-xs text-muted-foreground">
        <a href={photo.source_url} className="underline underline-offset-2">{photo.credit}</a>
        {" · "}<a href={photo.license_url} className="underline underline-offset-2">{photo.license}</a>
      </figcaption>
    </figure>
  );
}

function AirportDirectory() {
  const searchId = useId();
  const [airports, setAirports] = useState([]);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    api.get("/airports", { params: { limit: 200 } })
      .then(({ data }) => { setAirports(data); setStatus("ready"); })
      .catch(() => setStatus("error"));
  }, []);

  const search = query.trim().toLowerCase();
  const featured = FEATURED_AIRPORTS.map((code) => airports.find((airport) => airport.code === code)).filter(Boolean);
  const visible = search
    ? airports.filter((airport) => [airport.code, airport.city, airport.country, airport.name, airport.reference?.icao_code]
      .some((value) => value?.toLowerCase().includes(search)))
    : showAll ? airports : featured;

  return (
    <section id="airports" aria-labelledby="airports-title" className="scroll-mt-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="airports-title" className="font-display text-3xl font-bold sm:text-4xl">Explore airports</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Airport names, codes, and locations from <a href="https://ourairports.com/data/" className="underline underline-offset-4">OurAirports</a>.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <label htmlFor={searchId} className="sr-only">Search the airport directory</label>
          <Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <input id={searchId} type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="City, country, or airport code" className="h-10 w-full rounded-lg border bg-card pl-9 pr-3 text-sm" />
        </div>
      </div>
      {status === "loading" && <p role="status" className="text-sm text-muted-foreground">Loading airports…</p>}
      {status === "error" && <p role="alert" className="text-sm text-destructive">The airport directory is temporarily unavailable.</p>}
      {status === "ready" && visible.length === 0 && <p role="status" className="text-sm text-muted-foreground">No airports match your search.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((airport) => (
          <article key={airport.code} className="min-w-0 overflow-hidden rounded-2xl border bg-card">
            <AirportPhoto airport={airport} />
            <div className="flex min-w-0 items-start gap-4 p-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 font-mono text-sm font-bold text-primary">{airport.code}</div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold">{`${airport.city}, ${airport.country}`}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{airport.reference?.official_name || airport.name}</p>
                {airport.reference && (
                  <a className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    href={`https://ourairports.com/airports/${encodeURIComponent(airport.reference.reference_id)}/`}>
                    <MapPin aria-hidden="true" className="h-3.5 w-3.5" /> Airport map
                    {airport.reference.icao_code && <span className="ml-1 text-muted-foreground">· {airport.reference.icao_code}</span>}
                  </a>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
      {status === "ready" && !search && airports.length > featured.length && (
        <button type="button" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}
          className="mt-4 rounded-md py-2 text-sm font-semibold text-primary hover:underline">
          {showAll ? "Show featured airports" : `View all ${airports.length} airports`}
        </button>
      )}
    </section>
  );
}

export default function Landing() {
  const [offers, setOffers] = useState([]);

  useEffect(() => {
    api.get("/coupons").then(({ data }) => setOffers(data.slice(0, 3))).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        <section className="relative isolate overflow-hidden bg-[#102746] text-white">
          <img src={HERO_IMAGE} alt="" fetchPriority="high"
            className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_48%]" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#08182f] via-[#0b2442]/70 to-[#0b2442]/20" />
          <div className="mx-auto max-w-7xl px-5 pb-24 pt-12 sm:px-8 sm:pt-14">
            <h1 className="font-display max-w-xl text-5xl font-bold leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl">
              Find your<br className="hidden sm:block" /> next flight.
            </h1>
            <p className="mt-5 max-w-sm text-base text-sky-50 sm:text-lg">
              Compare fares, choose seats, and manage your trip in SkyBook Pro.
            </p>
            <a href="#airports" className="mt-4 inline-flex items-center gap-2 rounded-md py-2 text-sm font-semibold text-sky-50 hover:underline">
              Explore airports <ArrowDown aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>
        </section>
        <div className="relative z-10 mx-auto -mt-16 max-w-7xl px-5 sm:px-8">
          <FlightSearchWidget initial={{ source: "DEL", destination: "BOM" }} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <p>Flight schedules, fares, and availability use demo inventory.</p>
            <Link to="/flights/live" className="font-semibold text-primary hover:underline">Search live airline offers</Link>
          </div>
        </div>

        <div className="mx-auto max-w-7xl space-y-14 px-5 py-12 sm:px-8 sm:py-16">
          <AirportDirectory />
          {offers.length > 0 && (
            <section aria-labelledby="offers-title">
              <div className="mb-5 flex items-center justify-between gap-4">
                <h2 id="offers-title" className="font-display text-3xl font-bold sm:text-4xl">Booking offers</h2>
                <Link to="/coupons" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline" data-testid="link-view-all-offers">
                  View all <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {offers.map((offer) => (
                  <article key={offer.code} className="rounded-2xl border bg-card p-5" data-testid={`offer-card-${offer.code}`}>
                    <TicketPercent aria-hidden="true" className="mb-3 h-5 w-5 text-primary" />
                    <h3 className="font-semibold">{offer.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{offer.description}</p>
                    <p className="mt-3 font-mono text-sm font-semibold text-primary">{offer.code}</p>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-5 py-6 text-sm text-muted-foreground sm:px-8">
          <span>© {new Date().getFullYear()} SkyBook Pro</span>
          <Link to="/dashboard" className="hover:text-foreground">Manage my trips</Link>
        </div>
      </footer>
    </div>
  );
}
