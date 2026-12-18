import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/context/AuthContext";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid,
} from "recharts";
import { ArrowUpRight, Headphones, Plane, Users, Building2, Ticket, TrendingUp, RefreshCw, DollarSign, Sparkles, Settings2 } from "lucide-react";

const KPI_META = [
  { key: "today_revenue", label: "Today's Revenue", icon: DollarSign, format: (v) => `₹${Number(v).toLocaleString("en-IN")}`, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  { key: "today_bookings", label: "Today's Bookings", icon: Ticket, format: (v) => v, tone: "bg-primary/10 text-primary" },
  { key: "today_refunds", label: "Today's Refunds", icon: RefreshCw, format: (v) => v, tone: "bg-rose-500/10 text-rose-500" },
  { key: "total_flights", label: "Total Flights", icon: Plane, format: (v) => v, tone: "bg-blue-500/10 text-blue-500" },
  { key: "total_users", label: "Users", icon: Users, format: (v) => v, tone: "bg-amber-500/10 text-amber-500" },
  { key: "total_airports", label: "Airports", icon: Building2, format: (v) => v, tone: "bg-purple-500/10 text-purple-500" },
  { key: "total_airlines", label: "Airlines", icon: Sparkles, format: (v) => v, tone: "bg-teal-500/10 text-teal-500" },
  { key: "active_coupons", label: "Active Coupons", icon: TrendingUp, format: (v) => v, tone: "bg-orange-500/10 text-orange-500" },
];

export default function AdminDashboard() {
  const { user } = useAuth();
  const preferenceKey = `skybook.admin.overview.${user.id}`;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [preferences, setPreferences] = useState(() => {
    try { return JSON.parse(localStorage.getItem(preferenceKey)) || {}; }
    catch { return {}; }
  });
  const hidden = preferences.hidden || [];
  const days = preferences.days || 14;
  const sales = data?.sales_graph.slice(-days) || [];

  const refresh = useCallback(() => {
    setLoading(true);
    api.get("/admin/analytics")
      .then(r => setData(r.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);
  useEffect(refresh, [refresh]);

  function updatePreferences(value) {
    const next = { ...preferences, ...value };
    setPreferences(next);
    localStorage.setItem(preferenceKey, JSON.stringify(next));
  }

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <section className="rounded-3xl bg-[#102746] px-5 py-6 text-white sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-bold sm:text-4xl" data-testid="admin-title">SkyBook control center</h1>
              <p className="mt-2 text-sm text-sky-100">Manage staff access, booking operations, and flight inventory.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={refresh} disabled={loading} className="border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                <RefreshCw className="mr-2 h-4 w-4" /> Refresh
              </Button>
              <Popover>
                <PopoverTrigger asChild><Button variant="outline" className="border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                  <Settings2 className="mr-2 h-4 w-4" /> Customize
                </Button></PopoverTrigger>
                <PopoverContent className="w-64 space-y-3" align="end">
                  <label className="block text-sm font-medium">Chart period
                    <select value={days} onChange={(event) => updatePreferences({ days: Number(event.target.value) })}
                      className="mt-1 block h-9 w-full rounded-lg border bg-background px-2">
                      <option value={7}>Last 7 days</option><option value={14}>Last 14 days</option>
                    </select>
                  </label>
                  <fieldset className="space-y-2 text-sm">
                    <legend className="mb-1 font-medium">Visible metrics</legend>
                    {KPI_META.map(({ key, label }) => (
                      <label key={key} className="flex items-center gap-2">
                        <input type="checkbox" checked={!hidden.includes(key)} onChange={() => updatePreferences({
                          hidden: hidden.includes(key) ? hidden.filter((item) => item !== key) : [...hidden, key],
                        })} /> {label}
                      </label>
                    ))}
                  </fieldset>
                  <Button variant="ghost" size="sm" onClick={() => updatePreferences({ hidden: [], days: 14 })}>Reset layout</Button>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </section>
        <nav aria-label="Admin operations" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["People and access", "/admin/manage?tab=users", Users],
            ["Flight inventory", "/admin/manage?tab=flights", Plane],
            ["Booking records", "/admin/manage?tab=bookings", Ticket],
            ["Support and refunds", "/support", Headphones],
          ].map(([label, url, Icon]) => (
            <Link key={url} to={url} className="group flex items-center gap-3 rounded-2xl border bg-card p-4 text-sm font-semibold hover:border-primary/50">
              <Icon aria-hidden="true" className="h-5 w-5 text-primary" /> {label}
              <ArrowUpRight aria-hidden="true" className="ml-auto h-4 w-4 text-muted-foreground group-hover:text-primary" />
            </Link>
          ))}
        </nav>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
            {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
          </div>
        ) : !data ? (
          <div className="mt-10 rounded-2xl border border-destructive/40 bg-destructive/10 text-destructive p-6" data-testid="admin-error">
            Unable to load analytics. Ensure you're logged in as an admin.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
              {KPI_META.filter((metric) => !hidden.includes(metric.key)).map((k) => (
                <div
                  key={k.key}
                  className="rounded-2xl border border-border bg-card p-5"
                  data-testid={`admin-kpi-${k.key}`}
                >
                  <div className={`w-9 h-9 rounded-xl ${k.tone} grid place-items-center mb-3`}>
                    <k.icon className="w-4 h-4" />
                  </div>
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">{k.label}</div>
                  <div className="text-2xl font-display font-bold mt-1">{k.format(data.kpis[k.key])}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
              {/* Revenue graph */}
              <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display text-xl font-bold">Revenue · last {days} days</h3>
                <div className="h-72 mt-4" data-testid="revenue-chart">
                  <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 288 }}>
                    <LineChart data={sales}>
                      <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
                      <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(5)} />
                      <YAxis stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 11 }} />
                      <Tooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 12 }} />
                      <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Refunds */}
              <div className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display text-xl font-bold">Refunds vs Bookings</h3>
                <div className="h-72 mt-4" data-testid="refunds-chart">
                  <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 288 }}>
                    <BarChart data={sales}>
                      <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
                      <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                      <YAxis stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 10 }} />
                      <Tooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 12 }} />
                      <Bar dataKey="bookings" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="refunds" fill="hsl(var(--accent))" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8">
              <div className="rounded-2xl border border-border bg-card p-6" data-testid="top-routes">
                <h3 className="font-display text-xl font-bold">Routes by flight count</h3>
                <ul className="mt-4 divide-y divide-border">
                  {data.top_routes.map((r) => (
                    <li key={`${r.source}-${r.destination}`} className="py-3 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary grid place-items-center">
                          <Plane className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-semibold">{r.source} → {r.destination}</div>
                          <div className="text-xs text-muted-foreground">{r.flights} scheduled flights</div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6" data-testid="top-airlines">
                <h3 className="font-display text-xl font-bold">Top airlines</h3>
                <ul className="mt-4 divide-y divide-border">
                  {data.top_airlines.map((a) => (
                    <li key={a.airline} className="py-3 flex items-center justify-between">
                      <div>
                        <div className="font-semibold">{a.airline}</div>
                        <div className="text-xs text-muted-foreground">Avg. fare: ₹{Number(a.avg_base_fare).toLocaleString("en-IN")}</div>
                      </div>
                      <div className="text-sm text-primary font-semibold">{a.flights} flights</div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
