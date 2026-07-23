import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Plus, Trash2, Power, Pencil } from "lucide-react";

export default function AdminManager() {
  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Admin</div>
          <h1 className="font-display text-3xl md:text-4xl font-bold" data-testid="admin-manager-title">Data manager</h1>
          <p className="text-muted-foreground mt-1">Manage flights, airlines, airports and coupons directly.</p>
        </div>

        <Tabs defaultValue="flights" className="w-full">
          <TabsList className="bg-card border border-border">
            <TabsTrigger value="flights" data-testid="tab-flights">Flights</TabsTrigger>
            <TabsTrigger value="airlines" data-testid="tab-airlines">Airlines</TabsTrigger>
            <TabsTrigger value="airports" data-testid="tab-airports">Airports</TabsTrigger>
            <TabsTrigger value="coupons" data-testid="tab-coupons">Coupons</TabsTrigger>
          </TabsList>

          <TabsContent value="flights"><FlightsPanel /></TabsContent>
          <TabsContent value="airlines"><AirlinesPanel /></TabsContent>
          <TabsContent value="airports"><AirportsPanel /></TabsContent>
          <TabsContent value="coupons"><CouponsPanel /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function FlightsPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editItem, setEditItem] = useState(null);

  const load = () => {
    setLoading(true);
    api.get("/admin/flights?limit=200").then(r => setItems(r.data)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const toggleActive = async (f) => {
    try {
      await api.patch(`/admin/flights/${f.id}`, { active: !(f.active !== false) });
      toast.success(`Flight ${f.flight_number} ${f.active === false ? "activated" : "paused"}`);
      load();
    } catch (e) { toast.error("Failed"); }
  };

  const save = async (updates) => {
    try {
      await api.patch(`/admin/flights/${editItem.id}`, updates);
      toast.success("Flight updated");
      setEditItem(null);
      load();
    } catch { toast.error("Update failed"); }
  };

  const del = async (f) => {
    if (!confirm(`Delete ${f.flight_number}?`)) return;
    try {
      await api.delete(`/admin/flights/${f.id}`);
      toast.success("Flight deleted");
      load();
    } catch { toast.error("Delete failed"); }
  };

  return (
    <div className="rounded-2xl border border-border bg-card mt-4 p-4">
      {loading ? <Skeleton className="h-96" /> : (
        <div className="max-h-[70vh] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Flight</TableHead>
                <TableHead>Route</TableHead>
                <TableHead>Departure</TableHead>
                <TableHead>Fare</TableHead>
                <TableHead>Seats</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.slice(0, 100).map(f => (
                <TableRow key={f.id} data-testid={`row-flight-${f.id}`}>
                  <TableCell>
                    <div className="font-semibold">{f.flight_number}</div>
                    <div className="text-xs text-muted-foreground">{f.airline_name}</div>
                  </TableCell>
                  <TableCell>{f.source_code} → {f.destination_code}</TableCell>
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
                    <Button size="sm" variant="ghost" onClick={() => del(f)} data-testid={`del-${f.id}`}><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={!!editItem} onOpenChange={(o) => !o && setEditItem(null)}>
        <DialogContent className="bg-popover">
          <DialogHeader><DialogTitle>Edit flight</DialogTitle></DialogHeader>
          {editItem && <EditFlightForm flight={editItem} onSave={save} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditFlightForm({ flight, onSave }) {
  const [baseFare, setBaseFare] = useState(flight.base_fare);
  const [seats, setSeats] = useState(flight.available_seats);
  return (
    <div className="space-y-3">
      <div><Label>Flight</Label><div className="font-mono">{flight.flight_number}</div></div>
      <div>
        <Label>Base fare (₹)</Label>
        <Input type="number" value={baseFare} onChange={(e) => setBaseFare(Number(e.target.value))} data-testid="edit-base-fare" />
      </div>
      <div>
        <Label>Available seats</Label>
        <Input type="number" value={seats} onChange={(e) => setSeats(Number(e.target.value))} data-testid="edit-seats" />
      </div>
      <DialogFooter>
        <Button onClick={() => onSave({ base_fare: baseFare, available_seats: seats })} data-testid="save-flight" className="rounded-full">Save</Button>
      </DialogFooter>
    </div>
  );
}

function AirlinesPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", color: "#1E3A8A", rating: 4.0 });

  const load = () => api.get("/airlines").then(r => setItems(r.data)).finally(() => setLoading(false));
  useEffect(load, []);

  const create = async () => {
    try {
      await api.post("/admin/airlines", { ...form, rating: Number(form.rating) });
      toast.success("Airline created"); setOpen(false); setForm({ code: "", name: "", color: "#1E3A8A", rating: 4.0 }); load();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const del = async (code) => { if (!confirm(`Delete ${code}?`)) return; try { await api.delete(`/admin/airlines/${code}`); toast.success("Deleted"); load(); } catch { toast.error("Failed"); } };

  return (
    <div className="rounded-2xl border border-border bg-card mt-4 p-4">
      <div className="flex justify-end mb-3">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="rounded-full" data-testid="add-airline"><Plus className="w-4 h-4 mr-1" /> Add airline</Button></DialogTrigger>
          <DialogContent className="bg-popover">
            <DialogHeader><DialogTitle>New airline</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Code</Label><Input value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} data-testid="al-code" /></div>
              <div><Label>Name</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} data-testid="al-name" /></div>
              <div><Label>Color</Label><Input type="color" value={form.color} onChange={e => setForm({ ...form, color: e.target.value })} /></div>
              <div><Label>Rating</Label><Input type="number" step="0.1" min="1" max="5" value={form.rating} onChange={e => setForm({ ...form, rating: e.target.value })} data-testid="al-rating" /></div>
            </div>
            <DialogFooter><Button onClick={create} data-testid="save-airline">Create</Button></DialogFooter>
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
                <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => del(a.code)}><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button></TableCell>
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
  const [form, setForm] = useState({ code: "", name: "", city: "", country: "" });

  const load = () => api.get("/airports?limit=200").then(r => setItems(r.data)).finally(() => setLoading(false));
  useEffect(load, []);

  const create = async () => {
    try { await api.post("/admin/airports", form); toast.success("Airport added"); setOpen(false); setForm({ code: "", name: "", city: "", country: "" }); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const del = async (code) => { if (!confirm(`Delete ${code}?`)) return; try { await api.delete(`/admin/airports/${code}`); toast.success("Deleted"); load(); } catch { toast.error("Failed"); } };

  return (
    <div className="rounded-2xl border border-border bg-card mt-4 p-4">
      <div className="flex justify-end mb-3">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="rounded-full" data-testid="add-airport"><Plus className="w-4 h-4 mr-1" /> Add airport</Button></DialogTrigger>
          <DialogContent className="bg-popover">
            <DialogHeader><DialogTitle>New airport</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>IATA Code</Label><Input value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} data-testid="ap-code" /></div>
              <div><Label>Name</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} data-testid="ap-name" /></div>
              <div><Label>City</Label><Input value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} data-testid="ap-city" /></div>
              <div><Label>Country</Label><Input value={form.country} onChange={e => setForm({ ...form, country: e.target.value })} data-testid="ap-country" /></div>
            </div>
            <DialogFooter><Button onClick={create} data-testid="save-airport">Create</Button></DialogFooter>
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
                  <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => del(a.code)}><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function CouponsPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: "", title: "", description: "", discount_type: "percentage", discount_value: 10, max_discount: 1000, min_fare: 2000, category: "promo", active: true });

  const load = () => api.get("/admin/coupons").then(r => setItems(r.data)).finally(() => setLoading(false));
  useEffect(load, []);

  const create = async () => {
    try { await api.post("/admin/coupons", { ...form, discount_value: Number(form.discount_value), max_discount: Number(form.max_discount), min_fare: Number(form.min_fare) }); toast.success("Coupon created"); setOpen(false); load(); }
    catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const toggleActive = async (c) => { try { await api.patch(`/admin/coupons/${c.code}`, { active: !c.active }); load(); } catch { toast.error("Failed"); } };
  const del = async (c) => { if (!confirm(`Delete ${c.code}?`)) return; try { await api.delete(`/admin/coupons/${c.code}`); toast.success("Deleted"); load(); } catch { toast.error("Failed"); } };

  return (
    <div className="rounded-2xl border border-border bg-card mt-4 p-4">
      <div className="flex justify-end mb-3">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="rounded-full" data-testid="add-coupon"><Plus className="w-4 h-4 mr-1" /> Add coupon</Button></DialogTrigger>
          <DialogContent className="bg-popover max-w-lg">
            <DialogHeader><DialogTitle>New coupon</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Code</Label><Input value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} data-testid="cp-code" /></div>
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
            <DialogFooter><Button onClick={create} data-testid="save-coupon">Create</Button></DialogFooter>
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
                <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => del(c)}><Trash2 className="w-3.5 h-3.5 text-destructive" /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
