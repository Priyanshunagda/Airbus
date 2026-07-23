import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid,
} from "recharts";
import { Plane, Users, Building2, Ticket, TrendingUp, RefreshCw, DollarSign, Sparkles } from "lucide-react";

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
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/admin/analytics")
      .then(r => setData(r.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Admin Console</div>
          <h1 className="font-display text-3xl md:text-4xl font-bold" data-testid="admin-title">SkyBook Pro control center</h1>
          <p className="text-muted-foreground mt-1">Monitor bookings, revenue, and platform health in real time.</p>
        </motion.div>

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
              {KPI_META.map((k, i) => (
                <motion.div
                  key={k.key}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="rounded-2xl border border-border bg-card p-5"
                  data-testid={`admin-kpi-${k.key}`}
                >
                  <div className={`w-9 h-9 rounded-xl ${k.tone} grid place-items-center mb-3`}>
                    <k.icon className="w-4 h-4" />
                  </div>
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">{k.label}</div>
                  <div className="text-2xl font-display font-bold mt-1">{k.format(data.kpis[k.key])}</div>
                </motion.div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
              {/* Revenue graph */}
              <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-6">
                <h3 className="font-display text-xl font-bold">Revenue — last 14 days</h3>
                <div className="h-72 mt-4" data-testid="revenue-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.sales_graph}>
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
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.sales_graph.slice(-7)}>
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
                <h3 className="font-display text-xl font-bold">Popular routes</h3>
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
                      <div className="text-sm text-primary font-semibold">#{r.flights}</div>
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
      </div>
    </div>
  );
}
