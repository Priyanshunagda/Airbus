import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import api, { formatApiErrorDetail } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import UserAccessPanel from "@/components/AdminUserAccess";
import NewFlightForm from "@/components/AdminFlightEditor";
import { CABINS } from "@/lib/flightCabins";
import { FlightCoverage, AdminBookings } from "@/components/AdminOperations";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Plus, Trash2, Power, Pencil } from "lucide-react";

export default function AdminManager() {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const [params, setParams] = useSearchParams();
  const adminTabs = ["coverage", "airlines", "airports", "coupons", "users", "bookings"];
  const selectedTab = isAdmin && adminTabs.includes(params.get("tab")) ? params.get("tab") : "flights";

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6">
          <h1 className="font-display text-3xl md:text-4xl font-bold" data-testid="admin-manager-title">
            {isAdmin ? "SkyBook operations" : "Airline operations"}
          </h1>
          <p className="text-muted-foreground mt-1">
            {isAdmin ? "Manage flight inventory, travel data, and user access." : `Manage flight inventory for ${user.airline_code}.`}
          </p>
          {isAdmin && <Link to="/admin" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">Back to overview</Link>}
        </div>

        <Tabs value={selectedTab} onValueChange={(tab) => setParams({ tab })} className="w-full">
          <TabsList className="h-auto flex-wrap justify-start bg-card border border-border">
            <TabsTrigger value="flights" data-testid="tab-flights">Flights</TabsTrigger>
            {isAdmin && <>
              <TabsTrigger value="airlines" data-testid="tab-airlines">Airlines</TabsTrigger>
              <TabsTrigger value="airports" data-testid="tab-airports">Airports</TabsTrigger>
              <TabsTrigger value="coverage">Route coverage</TabsTrigger>
              <TabsTrigger value="bookings">Bookings</TabsTrigger>
              <TabsTrigger value="coupons" data-testid="tab-coupons">Coupons</TabsTrigger>
              <TabsTrigger value="users" data-testid="tab-users">User access</TabsTrigger>
            </>}
          </TabsList>

          <TabsContent value="flights"><FlightsPanel isAdmin={isAdmin} assignedAirline={user.airline_code} /></TabsContent>
          {isAdmin && <>
            <TabsContent value="airlines"><AirlinesPanel /></TabsContent>
            <TabsContent value="airports"><AirportsPanel /></TabsContent>
            <TabsContent value="coupons"><CouponsPanel /></TabsContent>
            <TabsContent value="users"><UserAccessPanel /></TabsContent>
            <TabsContent value="coverage"><FlightCoverage /></TabsContent>
            <TabsContent value="bookings"><AdminBookings /></TabsContent>
          </>}
        </Tabs>
      </div>
    </div>
  );
}

const FLIGHT_PAGE_SIZE = 35;

function FlightsPanel({ isAdmin, assignedAirline }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editItem, setEditItem] = useState(null);
  const [airlines, setAirlines] = useState([]);
  const [airports, setAirports] = useState([]);
  const [filters, setFilters] = useState({ destination: "", cabin: "", airline: "" });
  const [page, setPage] = useState(0);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback((signal) => {
    setLoading(true);
    return api.get("/admin/flights", { signal, params: {
      limit: FLIGHT_PAGE_SIZE + 1, offset: page * FLIGHT_PAGE_SIZE,
      destination: filters.destination || undefined, cabin: filters.cabin || undefined, airline: filters.airline || undefined,
    } }).then(({ data }) => setItems(data))
      .catch((error) => { if (!signal?.aborted) toast.error(formatApiErrorDetail(error.response?.data?.detail)); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, [page, filters]);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useEffect(() => {
    Promise.all([api.get("/airlines"), api.get("/airports?limit=200")])
      .then(([carriers, locations]) => { setAirlines(carriers.data); setAirports(locations.data); })
      .catch(() => toast.error("Couldn’t load airlines and airports"));
  }, []);

  async function createFlight(data) {
    setSaving(true);
    try {
      const { data: flight } = await api.post("/admin/flights", data);
      toast.success(`${flight.flight_number} created`);
      setCreating(false);
      setFilters({ destination: "", cabin: "", airline: "" });
      setPage(0);
    } catch (error) {
      toast.error("Couldn’t create flight", { description: formatApiErrorDetail(error.response?.data?.detail) });
    } finally {
      setSaving(false);
    }
  }

  const toggleActive = async (f) => {
    try {
      await api.patch(`/admin/flights/${f.id}`, { active: !(f.active !== false) });
      toast.success(`Flight ${f.flight_number} ${f.active === false ? "activated" : "paused"}`);
      load();
    } catch (error) {
      toast.error(`Couldn’t change the status of ${f.flight_number}`, {
        description: formatApiErrorDetail(error.response?.data?.detail),
      });
    }
  };

  const save = async (updates) => {
    try {
      await api.patch(`/admin/flights/${editItem.id}`, updates);
      toast.success(`${editItem.flight_number} updated`);
      setEditItem(null);
      load();
    } catch (error) {
      toast.error(`Couldn’t update ${editItem.flight_number}`, {
        description: formatApiErrorDetail(error.response?.data?.detail),
      });
    }
  };

  const del = async (f) => {
    if (!confirm(`Archive ${f.flight_number}? It will be removed from flight search.`)) return;
    try {
      await api.delete(`/admin/flights/${f.id}`);
      toast.success(`${f.flight_number} archived`);
      load();
    } catch (error) {
      toast.error(`Couldn’t delete ${f.flight_number}`, {
        description: formatApiErrorDetail(error.response?.data?.detail),
      });
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card mt-4 p-4">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        {[
          ["destination", "Destination", airports.map((a) => [a.code, `${a.city} (${a.code})`])],
          ["cabin", "Cabin", Object.entries(CABINS)],
          ...(isAdmin ? [["airline", "Airline", airlines.map((a) => [a.code, a.name])]] : []),
        ].map(([field, label, options]) => (
          <div key={field} className="min-w-32">
            <Label htmlFor={`flight-filter-${field}`}>{label}</Label>
            <select id={`flight-filter-${field}`} value={filters[field]} className="mt-1 block h-9 rounded-lg border bg-background px-2 text-sm"
              onChange={(event) => { setFilters({ ...filters, [field]: event.target.value }); setPage(0); }}>
              <option value="">All</option>
              {options.map(([value, name]) => <option key={value} value={value} label={name} />)}
            </select>
          </div>
        ))}
        <Button className="sm:ml-auto" onClick={() => setCreating(true)} disabled={!airports.length || !airlines.length}>
          <Plus className="mr-2 h-4 w-4" /> Add flight
        </Button>
      </div>
      {loading ? <Skeleton className="h-96" /> : (
        <div className="max-h-[70vh] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Flight</TableHead>
                <TableHead>Route</TableHead>
                <TableHead>Cabin</TableHead>
                <TableHead>Departure</TableHead>
                <TableHead>Fare</TableHead>
                <TableHead>Seats</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 && <TableRow><TableCell colSpan={8}>No flights match the filters.</TableCell></TableRow>}
              {items.slice(0, FLIGHT_PAGE_SIZE).map(f => (
                <TableRow key={f.id} data-testid={`row-flight-${f.id}`}>
                  <TableCell>
                    <div className="font-semibold">{f.flight_number}</div>
                    <div className="text-xs text-muted-foreground">{f.airline_name}</div>
                  </TableCell>
                  <TableCell>{f.source_code} → {f.destination_code}</TableCell>
                  <TableCell>{CABINS[f.cabin_class]}</TableCell>
                  <TableCell className="text-xs">{new Date(f.departure_time).toLocaleString()}</TableCell>
                  <TableCell>₹{Number(f.base_fare).toLocaleString("en-IN")}</TableCell>
                  <TableCell>{f.available_seats}/{f.total_seats}</TableCell>
                  <TableCell>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${f.active === false ? "bg-muted text-muted-foreground" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"}`}>
                      {f.active === false ? "Paused" : "Active"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right space-x-1">
                    <Button size="sm" variant="ghost" onClick={() => toggleActive(f)} data-testid={`toggle-${f.id}`}><Power className="w-3.5 h-3.5" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditItem(f)} data-testid={`edit-${f.id}`}><Pencil className="w-3.5 h-3.5" /></Button>
                    {isAdmin && <Button size="sm" variant="ghost" onClick={() => del(f)} data-testid={`del-${f.id}`} aria-label="Archive flight"><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-3">
        <Button size="sm" variant="outline" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</Button>
        <span className="self-center text-sm text-muted-foreground">Page {page + 1}</span>
        <Button size="sm" variant="outline" disabled={items.length <= FLIGHT_PAGE_SIZE || loading} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
      <Dialog open={creating} onOpenChange={(open) => { if (!saving) setCreating(open); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-popover sm:max-w-2xl">
          <DialogHeader><DialogTitle>Add flight</DialogTitle>
            <DialogDescription>Enter the schedule, cabin, seats, and fare for this listing.</DialogDescription>
          </DialogHeader>
          {creating && <NewFlightForm airports={airports} airlines={airlines} assignedAirline={assignedAirline} saving={saving} onSave={createFlight} />}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editItem} onOpenChange={(o) => !o && setEditItem(null)}>
        <DialogContent className="bg-popover">
          <DialogHeader><DialogTitle>Edit flight</DialogTitle></DialogHeader>
          {editItem && <EditFlightForm flight={editItem} onSave={save} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function localDateTime(value) {
  const instant = new Date(value);
  return new Date(instant.valueOf() - instant.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function EditFlightForm({ flight, onSave }) {
  const [baseFare, setBaseFare] = useState(flight.base_fare);
  const [seats, setSeats] = useState(flight.available_seats);
  const [cabin, setCabin] = useState(flight.cabin_class);
  const [departure, setDeparture] = useState(() => localDateTime(flight.departure_time));
  const [arrival, setArrival] = useState(() => localDateTime(flight.arrival_time));
  return (
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const changes = { base_fare: baseFare, available_seats: seats, cabin_class: cabin };
      if (departure !== localDateTime(flight.departure_time)) changes.departure_time = new Date(departure).toISOString();
      if (arrival !== localDateTime(flight.arrival_time)) changes.arrival_time = new Date(arrival).toISOString();
      onSave(changes);
    }}>
      <div><Label>Flight</Label><div className="font-mono">{flight.flight_number}</div></div>
      <div>
        <Label>Base fare (₹)</Label>
        <Input required min="0" step="0.01" type="number" value={baseFare} onChange={(e) => setBaseFare(Number(e.target.value))} data-testid="edit-base-fare" />
      </div>
      <div>
        <Label>Available seats</Label>
        <Input required min="0" max={flight.total_seats} type="number" value={seats} onChange={(e) => setSeats(Number(e.target.value))} data-testid="edit-seats" />
      </div>
      <div><Label htmlFor="edit-flight-cabin">Cabin</Label>
        <select id="edit-flight-cabin" className="block h-9 w-full rounded-md border bg-background px-2" value={cabin}
          onChange={(event) => setCabin(event.target.value)}>
          {Object.entries(CABINS).map(([value, label]) => <option key={value} value={value} label={label} />)}
        </select>
      </div>
      <div><Label htmlFor="edit-flight-departure">Departure · local time</Label>
        <Input id="edit-flight-departure" required type="datetime-local" value={departure} onChange={(event) => setDeparture(event.target.value)} />
      </div>
      <div><Label htmlFor="edit-flight-arrival">Arrival · local time</Label>
        <Input id="edit-flight-arrival" required type="datetime-local" value={arrival} onChange={(event) => setArrival(event.target.value)} />
      </div>
      <DialogFooter>
        <Button type="submit" data-testid="save-flight" className="rounded-full">Save</Button>
      </DialogFooter>
    </form>
  );
}

function AirlinesPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", color: "#1E3A8A", rating: 4.0 });

  const load = useCallback((signal) => {
    api.get("/airlines", { signal })
      .then(({ data }) => { if (!signal?.aborted) setItems(data); })
      .catch((error) => { if (!signal?.aborted) toast.error("Couldn’t load airlines", { description: formatApiErrorDetail(error.response?.data?.detail) }); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const create = async () => {
    try {
      const data = { ...form, rating: Number(form.rating) };
      if (editing) await api.put(`/admin/airlines/${form.code}`, data);
      else await api.post("/admin/airlines", data);
      toast.success(editing ? "Airline updated" : "Airline created");
      setOpen(false);
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };
  const del = async (code) => { if (!confirm(`Delete ${code}?`)) return; try { await api.delete(`/admin/airlines/${code}`); toast.success("Deleted"); load(); } catch { toast.error("Failed"); } };

  return (
    <div className="rounded-2xl border border-border bg-card mt-4 p-4">
      <div className="flex justify-end mb-3">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="rounded-full" data-testid="add-airline"
            onClick={() => { setEditing(false); setForm({ code: "", name: "", color: "#1E3A8A", rating: 4.0 }); }}><Plus className="w-4 h-4 mr-1" /> Add airline</Button></DialogTrigger>
          <DialogContent className="bg-popover">
            <DialogHeader><DialogTitle>{editing ? "Edit airline" : "New airline"}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Code</Label><Input disabled={editing} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} data-testid="al-code" /></div>
              <div><Label>Name</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} data-testid="al-name" /></div>
              <div><Label>Color</Label><Input type="color" value={form.color} onChange={e => setForm({ ...form, color: e.target.value })} /></div>
              <div><Label>Rating</Label><Input type="number" step="0.1" min="1" max="5" value={form.rating} onChange={e => setForm({ ...form, rating: e.target.value })} data-testid="al-rating" /></div>
            </div>
            <DialogFooter><Button onClick={create} data-testid="save-airline">{editing ? "Save airline" : "Create"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {loading ? <Skeleton className="h-96" /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Name</TableHead><TableHead>Rating</TableHead><TableHead>Color</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {items.map(a => (
              <TableRow key={a.code} data-testid={`row-airline-${a.code}`}>
                <TableCell className="font-mono">{a.code}</TableCell>
                <TableCell>{a.name}</TableCell>
                <TableCell>{a.rating?.toFixed(1)}</TableCell>
                <TableCell><span className="inline-block w-5 h-5 rounded" style={{ backgroundColor: a.color }} /></TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="ghost" aria-label={`Edit airline ${a.code}`} onClick={() => { setForm(a); setEditing(true); setOpen(true); }}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button size="sm" variant="ghost" aria-label={`Delete airline ${a.code}`} onClick={() => del(a.code)}><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function AirportsPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", city: "", country: "" });
  const [editingPhoto, setEditingPhoto] = useState(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const load = useCallback((signal) => {
    api.get("/airports?limit=200", { signal })
      .then(({ data }) => { if (!signal?.aborted) setItems(data); })
      .catch((error) => { if (!signal?.aborted) toast.error("Couldn’t load airports", { description: formatApiErrorDetail(error.response?.data?.detail) }); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const create = async () => {
    try {
      if (editing) await api.put(`/admin/airports/${form.code}`, form);
      else await api.post("/admin/airports", form);
      toast.success(editing ? "Airport updated" : "Airport added");
      setOpen(false);
      load();
    }
    catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };
  const del = async (code) => { if (!confirm(`Delete ${code}?`)) return; try { await api.delete(`/admin/airports/${code}`); toast.success("Deleted"); load(); } catch { toast.error("Failed"); } };

  async function savePhoto(event) {
    event.preventDefault();
    setSavingPhoto(true);
    try {
      const { data } = await api.put(`/admin/airports/${editingPhoto.code}/photo`, editingPhoto.fields);
      setItems((current) => current.map((airport) => airport.code === editingPhoto.code ? { ...airport, photo: data } : airport));
      setEditingPhoto(null);
      toast.success("Airport photo updated");
    } catch (error) {
      toast.error("Couldn’t save airport photo", { description: formatApiErrorDetail(error.response?.data?.detail) });
    } finally {
      setSavingPhoto(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card mt-4 p-4">
      <div className="flex justify-end mb-3">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="rounded-full" data-testid="add-airport"
            onClick={() => { setEditing(false); setForm({ code: "", name: "", city: "", country: "" }); }}><Plus className="w-4 h-4 mr-1" /> Add airport</Button></DialogTrigger>
          <DialogContent className="bg-popover">
            <DialogHeader><DialogTitle>{editing ? "Edit airport" : "New airport"}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>IATA Code</Label><Input disabled={editing} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} data-testid="ap-code" /></div>
              <div><Label>Name</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} data-testid="ap-name" /></div>
              <div><Label>City</Label><Input value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} data-testid="ap-city" /></div>
              <div><Label>Country</Label><Input value={form.country} onChange={e => setForm({ ...form, country: e.target.value })} data-testid="ap-country" /></div>
            </div>
            <DialogFooter><Button onClick={create} data-testid="save-airport">{editing ? "Save airport" : "Create"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {loading ? <Skeleton className="h-96" /> : (
        <div className="max-h-[70vh] overflow-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Name</TableHead><TableHead>City</TableHead><TableHead>Country</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {items.map(a => (
                <TableRow key={a.code} data-testid={`row-airport-${a.code}`}>
                  <TableCell className="font-mono">{a.code}</TableCell>
                  <TableCell>{a.name}</TableCell>
                  <TableCell>{a.city}</TableCell>
                  <TableCell>{a.country}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <Button size="sm" variant="ghost" aria-label={`Edit airport ${a.code}`} onClick={() => { setForm(a); setEditing(true); setOpen(true); }}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button size="sm" variant="outline" onClick={() => setEditingPhoto({ code: a.code, fields: a.photo || {} })}>
                      {a.photo ? "Edit photo" : "Add photo"}
                    </Button>
                    <Button size="sm" variant="ghost" aria-label={`Delete airport ${a.code}`} onClick={() => del(a.code)}><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Dialog open={Boolean(editingPhoto)} onOpenChange={(next) => { if (!next && !savingPhoto) setEditingPhoto(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-popover">
          <DialogHeader><DialogTitle>Airport photo · {editingPhoto?.code}</DialogTitle>
            <DialogDescription>Use a photo you have permission to share and include its source and license.</DialogDescription>
          </DialogHeader>
          {editingPhoto && <form onSubmit={savePhoto} className="space-y-3">
            {[
              ["url", "Image URL", "url"], ["source_url", "Source page", "url"], ["credit", "Photographer or credit", "text"],
              ["license", "License name", "text"], ["license_url", "License URL", "url"],
            ].map(([field, label, type]) => (
              <div key={field}><Label htmlFor={`airport-photo-${field}`}>{label}</Label>
                <Input id={`airport-photo-${field}`} required type={type} value={editingPhoto.fields[field] || ""}
                  onChange={(event) => setEditingPhoto({ ...editingPhoto, fields: { ...editingPhoto.fields, [field]: event.target.value } })} /></div>
            ))}
            <DialogFooter><Button type="submit" disabled={savingPhoto}>{savingPhoto ? "Saving…" : "Save photo"}</Button></DialogFooter>
          </form>}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const NEW_COUPON = { code: "", title: "", description: "", discount_type: "percentage", discount_value: 10, max_discount: 1000, min_fare: 2000, category: "promo", active: true };

function CouponsPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(NEW_COUPON);

  const load = useCallback((signal) => {
    api.get("/admin/coupons", { signal })
      .then(({ data }) => { if (!signal?.aborted) setItems(data); })
      .catch((error) => { if (!signal?.aborted) toast.error("Couldn’t load coupons", { description: formatApiErrorDetail(error.response?.data?.detail) }); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const create = async () => {
    try {
      const coupon = { ...form, discount_value: Number(form.discount_value), max_discount: Number(form.max_discount), min_fare: Number(form.min_fare) };
      if (editing) await api.patch(`/admin/coupons/${form.code}`, coupon);
      else await api.post("/admin/coupons", coupon);
      toast.success(editing ? "Coupon updated" : "Coupon created");
      setOpen(false);
      load();
    }
    catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };
  const toggleActive = async (c) => { try { await api.patch(`/admin/coupons/${c.code}`, { active: !c.active }); load(); } catch { toast.error("Failed"); } };
  const del = async (c) => { if (!confirm(`Delete ${c.code}?`)) return; try { await api.delete(`/admin/coupons/${c.code}`); toast.success("Deleted"); load(); } catch { toast.error("Failed"); } };

  return (
    <div className="rounded-2xl border border-border bg-card mt-4 p-4">
      <div className="flex justify-end mb-3">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="rounded-full" data-testid="add-coupon"
            onClick={() => { setEditing(false); setForm(NEW_COUPON); }}><Plus className="w-4 h-4 mr-1" /> Add coupon</Button></DialogTrigger>
          <DialogContent className="bg-popover max-w-lg">
            <DialogHeader><DialogTitle>{editing ? "Edit coupon" : "New coupon"}</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Code</Label><Input disabled={editing} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} data-testid="cp-code" /></div>
              <div><Label>Title</Label><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} data-testid="cp-title" /></div>
              <div className="col-span-2"><Label>Description</Label><Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} data-testid="cp-desc" /></div>
              <div><Label>Type</Label>
                <select value={form.discount_type} onChange={e => setForm({ ...form, discount_type: e.target.value })} className="w-full h-10 rounded-xl border border-input bg-background px-2">
                  <option value="percentage">Percentage</option>
                  <option value="flat">Flat</option>
                </select>
              </div>
              <div><Label>Value</Label><Input type="number" value={form.discount_value} onChange={e => setForm({ ...form, discount_value: e.target.value })} /></div>
              <div><Label>Max discount</Label><Input type="number" value={form.max_discount} onChange={e => setForm({ ...form, max_discount: e.target.value })} /></div>
              <div><Label>Min fare</Label><Input type="number" value={form.min_fare} onChange={e => setForm({ ...form, min_fare: e.target.value })} /></div>
              <div><Label>Category</Label><Input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></div>
            </div>
            <DialogFooter><Button onClick={create} data-testid="save-coupon">{editing ? "Save coupon" : "Create"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {loading ? <Skeleton className="h-96" /> : (
        <Table>
          <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Title</TableHead><TableHead>Discount</TableHead><TableHead>Min fare</TableHead><TableHead>Active</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {items.map(c => (
              <TableRow key={c.code} data-testid={`row-coupon-${c.code}`}>
                <TableCell className="font-mono">{c.code}</TableCell>
                <TableCell>{c.title}</TableCell>
                <TableCell>{c.discount_type === "percentage" ? `${c.discount_value}%` : `₹${c.discount_value}`} (max ₹{c.max_discount})</TableCell>
                <TableCell>₹{c.min_fare}</TableCell>
                <TableCell><Switch checked={c.active} onCheckedChange={() => toggleActive(c)} data-testid={`cp-active-${c.code}`} /></TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="ghost" aria-label={`Edit coupon ${c.code}`} onClick={() => { setForm(c); setEditing(true); setOpen(true); }}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button size="sm" variant="ghost" aria-label={`Delete coupon ${c.code}`} onClick={() => del(c)}><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
