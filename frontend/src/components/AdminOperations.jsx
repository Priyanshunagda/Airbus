import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CABINS } from "@/lib/flightCabins";
import api, { formatApiErrorDetail } from "@/lib/api";
import { toast } from "sonner";

export function FlightCoverage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const load = useCallback(() => api.get("/admin/flight-coverage")
    .then(({ data }) => { setData(data); setError(""); })
    .catch((requestError) => setError(formatApiErrorDetail(requestError.response?.data?.detail))), []);
  useEffect(() => { load(); }, [load]);

  async function fillDemo() {
    setBusy(true);
    try {
      const { data } = await api.post("/admin/flight-coverage/demo");
      toast.success("Demo schedule refreshed", { description: `${data.added} cabin listings added.` });
      await load();
    } catch (requestError) {
      toast.error("Couldn’t refresh demo schedule", { description: formatApiErrorDetail(requestError.response?.data?.detail) });
    } finally { setBusy(false); }
  }

  const search = query.trim().toLowerCase();
  const airports = data?.destinations.filter((airport) => [airport.code, airport.city, airport.country].some((value) => value.toLowerCase().includes(search))) || [];

  return (
    <section className="mt-4 rounded-2xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Destination coverage</h2>
          <p className="mt-1 text-sm text-muted-foreground">Upcoming listings with available seats by route type and cabin.</p>
          {data && <p className="mt-2 text-sm text-muted-foreground">Live provider {data.live_configured ? "configured" : "requires a Duffel access token"}</p>}
        </div>
        <Button variant="outline" disabled={busy} onClick={fillDemo}>{busy ? "Refreshing…" : "Refresh demo schedule"}</Button>
      </div>
      <Input className="my-4 sm:max-w-xs" type="search" aria-label="Find a destination"
        placeholder="Search by city, code, or country" value={query} onChange={(event) => setQuery(event.target.value)} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!data && !error && <p role="status" className="text-sm text-muted-foreground">Loading coverage…</p>}
      {data && (
        <Table>
          <TableHeader><TableRow><TableHead>Destination</TableHead><TableHead>Domestic arrivals</TableHead><TableHead>International arrivals</TableHead></TableRow></TableHeader>
          <TableBody>
            {airports.map((airport) => (
              <TableRow key={airport.code}>
                <TableCell className="font-medium">{airport.city} ({airport.code})<p className="text-xs text-muted-foreground">{airport.country}</p></TableCell>
                {["domestic", "international"].map((kind) => (
                  <TableCell key={kind}>
                    <div className="flex min-w-44 flex-wrap gap-1.5">
                      {data.cabins.map((cabin) => (
                        <span key={cabin} className={`rounded-md px-2 py-1 text-xs ${airport[kind][cabin] ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                          {CABINS[cabin]} {airport[kind][cabin] || 0}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {airports.length === 0 && <TableRow><TableCell colSpan={3}>No airports match your search.</TableCell></TableRow>}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

export function AdminBookings() {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const pageSize = 25;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      api.get("/admin/bookings", { params: { q: query, status: status || undefined, limit: pageSize + 1, offset: page * pageSize }, signal: controller.signal })
        .then(({ data }) => setBookings(data))
        .catch((requestError) => { if (!controller.signal.aborted) setError(formatApiErrorDetail(requestError.response?.data?.detail)); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, status, page]);

  return (
    <section className="mt-4 rounded-2xl border bg-card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-semibold">Booking records</h2><p className="text-sm text-muted-foreground">Find reservations by PNR or contact email.</p></div>
        <Link to="/support" className="text-sm font-medium text-primary hover:underline">Open refund and support workspace</Link>
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <Input type="search" aria-label="Search bookings" placeholder="PNR or contact email" className="sm:max-w-xs"
          value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
        <select aria-label="Booking status" className="h-9 rounded-md border bg-background px-3 text-sm" value={status}
          onChange={(event) => { setStatus(event.target.value); setPage(0); }}>
          <option value="">All statuses</option><option value="confirmed">Confirmed</option>
          <option value="pending_payment">Pending payment</option><option value="cancelled">Cancelled</option>
        </select>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div aria-busy={loading}><Table>
        <TableHeader><TableRow><TableHead>PNR</TableHead><TableHead>Contact</TableHead><TableHead>Status</TableHead>
          <TableHead>Payment</TableHead><TableHead>Fare</TableHead><TableHead>Created</TableHead></TableRow></TableHeader>
        <TableBody>
          {bookings.slice(0, pageSize).map((booking) => (
            <TableRow key={booking.id}><TableCell className="font-mono">{booking.pnr}</TableCell><TableCell>{booking.contact_email}</TableCell>
              <TableCell className="capitalize">{booking.status?.replaceAll("_", " ")}</TableCell>
              <TableCell className="capitalize">{booking.payment_status}</TableCell>
              <TableCell>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(booking.price_breakdown?.final_price || 0)}</TableCell>
              <TableCell>{new Date(booking.created_at).toLocaleString()}</TableCell></TableRow>
          ))}
          {!loading && bookings.length === 0 && <TableRow><TableCell colSpan={6}>No matching bookings.</TableCell></TableRow>}
        </TableBody>
      </Table></div>
      <div className="mt-4 flex justify-end gap-3">
        <Button size="sm" variant="outline" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</Button>
        <span className="self-center text-sm text-muted-foreground">Page {page + 1}</span>
        <Button size="sm" variant="outline" disabled={bookings.length <= pageSize || loading} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
    </section>
  );
}
