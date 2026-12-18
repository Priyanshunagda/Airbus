import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { CABINS } from "@/lib/flightCabins";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import api, { formatApiErrorDetail } from "@/lib/api";

const selectClass = "h-9 w-full rounded-md border bg-background px-3 text-sm";

export default function LiveFlights() {
  const [airports, setAirports] = useState([]);
  const [configured, setConfigured] = useState(null);
  const [form, setForm] = useState({
    origin: "", destination: "", departure: "", return_date: "", adults: 1, ages: "",
    cabin: "economy", max_connections: 1,
  });
  const [offers, setOffers] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    Promise.all([api.get("/airports?limit=200"), api.get("/flight-provider")])
      .then(([catalog, provider]) => {
        setAirports(catalog.data);
        setConfigured(provider.data.configured);
      })
      .catch(() => setError("Couldn’t load airline search. Try again shortly."));
  }, []);

  async function findOffers(event) {
    event.preventDefault();
    setError("");
    if (form.ages.trim() && !/^\s*\d+\s*(,\s*\d+\s*)*$/.test(form.ages)) {
      setError("Enter each child’s age in years, separated by commas.");
      return;
    }
    setBusy(true);
    setOffers(null);
    try {
      const { data } = await api.post("/flights/live/search", {
        origin: form.origin, destination: form.destination, departure: form.departure,
        return_date: form.return_date || null, adults: Number(form.adults), cabin: form.cabin,
        max_connections: Number(form.max_connections),
        child_ages: form.ages.trim() ? form.ages.split(",").map((part) => Number(part.trim())) : [],
      });
      setOffers(data.offers);
    } catch (requestError) {
      setError(formatApiErrorDetail(requestError.response?.data?.detail));
    } finally { setBusy(false); }
  }

  return (
    <>
      <Navbar />
      <main className="mx-auto min-h-screen max-w-5xl px-5 py-8 sm:px-8">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Live flight offers</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">Compare current fares and schedules from participating airlines. Search results are for comparison. Ticketing is handled by the airline.</p>
        {configured === false && (
          <div className="mt-5 rounded-xl border bg-card p-4 text-sm">
            Live flight search is unavailable until a provider account is connected.
            <Link to="/" className="ml-2 font-medium text-primary underline">Search demo flights</Link>
          </div>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">{error}</p>}
        {configured && <form onSubmit={findOffers} className="mt-6 rounded-2xl border bg-card p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[["origin", "From"], ["destination", "To"]].map(([key, label]) => (
              <div key={key}><Label htmlFor={`live-${key}`}>{label}</Label>
                <select id={`live-${key}`} className={selectClass} value={form[key]} required onChange={(event) => update(key, event.target.value)}>
                  <option value="">Select airport</option>
                  {airports.map((airport) => <option key={airport.code} value={airport.code} label={`${airport.city} (${airport.code})`} />)}
                </select>
              </div>
            ))}
            <div><Label htmlFor="live-departure">Departure</Label><Input id="live-departure" type="date" required value={form.departure} onChange={(event) => update("departure", event.target.value)} /></div>
            <div><Label htmlFor="live-return">Return (optional)</Label><Input id="live-return" type="date" min={form.departure || undefined} value={form.return_date} onChange={(event) => update("return_date", event.target.value)} /></div>
            <div><Label htmlFor="live-cabin">Cabin</Label>
              <select id="live-cabin" className={selectClass} value={form.cabin} onChange={(event) => update("cabin", event.target.value)}>
                {Object.entries(CABINS).map(([key, label]) => <option key={key} value={key} label={label} />)}
              </select>
            </div>
            <div><Label htmlFor="live-adults">Adults</Label><Input id="live-adults" type="number" min="1" max="9" required value={form.adults} onChange={(event) => update("adults", event.target.value)} /></div>
            <div><Label htmlFor="live-ages">Child ages (optional)</Label><Input id="live-ages" placeholder="Example: 0, 7" value={form.ages} onChange={(event) => update("ages", event.target.value)} /></div>
            <div><Label htmlFor="live-stops">Maximum connections</Label>
              <select id="live-stops" className={selectClass} value={form.max_connections} onChange={(event) => update("max_connections", event.target.value)}>
                <option value="0">Direct only</option><option value="1">One connection</option><option value="2">Two connections</option>
              </select>
            </div>
          </div>
          <Button type="submit" className="mt-4" disabled={busy}>{busy ? "Searching airlines…" : "Search live offers"}</Button>
        </form>}
        {offers && <section aria-label="Airline offers" className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold">{offers.length ? `${offers.length} matching offers` : "No airline offers found"}</h2>
          {offers.map((offer) => (
            <article key={offer.id} className="grid gap-4 rounded-2xl border bg-card p-5 sm:grid-cols-[1fr_auto]">
              <div className="space-y-3">
                {offer.itineraries.map((segments, i) => (
                  <div key={i}>
                    <h3 className="font-semibold">{i === 0 ? "Outbound" : "Return"}</h3>
                    {segments.map((segment) => (
                      <p key={`${segment.flight_number}-${segment.departure}`} className="mt-1 text-sm text-muted-foreground">
                        {segment.origin} → {segment.destination} · {segment.departure.replace("T", " ")} → {segment.arrival.replace("T", " ")} · {segment.flight_number} · operated by {segment.operating_carrier}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
              <div>
                <p className="text-xl font-bold">{offer.currency} {offer.total_amount}</p>
                <p className="text-xs text-muted-foreground">Total for all travelers</p>
                <p className="mt-1 text-xs text-muted-foreground">Expires {new Date(offer.expires_at).toLocaleString()}</p>
              </div>
            </article>
          ))}
        </section>}
      </main>
    </>
  );
}
