import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import api from "@/lib/api";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Wallet, Ticket, Heart, Bell, Plane, Download, X } from "lucide-react";
import { Link } from "react-router-dom";

function currency(v) { return `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }

export default function CustomerDashboard() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api.get("/bookings").then(r => setBookings(r.data)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const cancel = async (b) => {
    if (!confirm(`Cancel booking ${b.pnr}? A refund (85% for paid bookings) will be credited to your wallet.`)) return;
    try {
      const { data } = await api.post(`/bookings/${b.id}/cancel`);
      toast.success(data.refund_amount ? `Cancelled — ${currency(data.refund_amount)} refunded to wallet` : "Cancelled");
      load();
    } catch (e) { toast.error("Cancel failed"); }
  };

  const downloadTicket = async (b) => {
    const token = localStorage.getItem("skybook_token");
    const resp = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/bookings/${b.id}/ticket`, { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) { toast.error("Ticket unavailable"); return; }
    const blob = await resp.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `SkyBook_${b.pnr}.pdf`;
    a.click();
  };

  const confirmedCount = bookings.filter(b => b.status === "confirmed").length;

  const stats = [
    { label: "Wallet Balance", value: currency(user?.wallet_balance || 0), icon: Wallet, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    { label: "Confirmed Trips", value: confirmedCount, icon: Ticket, tone: "bg-primary/10 text-primary" },
    { label: "Total Bookings", value: bookings.length, icon: Plane, tone: "bg-blue-500/10 text-blue-500" },
    { label: "Notifications", value: 3, icon: Bell, tone: "bg-amber-500/10 text-amber-500" },
  ];

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="font-display text-3xl md:text-4xl font-bold" data-testid="customer-dashboard-title">
            Welcome, {user?.name?.split(" ")[0] || "traveler"}
          </h1>
          <p className="text-muted-foreground mt-1">Manage your trips, wallet and preferences in one place.</p>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
          {stats.map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-2xl border border-border bg-card p-5" data-testid={`kpi-${s.label.toLowerCase().replace(/\s+/g, "-")}`}>
              <div className={`w-10 h-10 rounded-xl ${s.tone} grid place-items-center mb-3`}>
                <s.icon className="w-5 h-5" />
              </div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">{s.label}</div>
              <div className="text-2xl font-display font-bold mt-1">{s.value}</div>
            </motion.div>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-6" data-testid="bookings-panel">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold">Your bookings</h3>
              <Link to="/"><Button variant="outline" size="sm" className="rounded-full">Book new</Button></Link>
            </div>
            {loading ? (
              <div className="mt-4 space-y-2">{[...Array(2)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
            ) : bookings.length === 0 ? (
              <div className="mt-6 p-8 rounded-xl border border-dashed border-border text-center text-sm text-muted-foreground">
                No bookings yet. Search for flights to get started.
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {bookings.map(b => (
                  <li key={b.id} className="rounded-xl border border-border p-4" data-testid={`booking-${b.id}`}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs text-muted-foreground">PNR</div>
                        <div className="font-mono font-bold text-lg">{b.pnr}</div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Status</div>
                        <div className={`text-sm font-semibold capitalize ${b.status === "confirmed" ? "text-emerald-600 dark:text-emerald-400" : b.status === "cancelled" ? "text-destructive" : "text-amber-500"}`}>
                          {b.status.replace("_", " ")}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Passengers</div>
                        <div className="text-sm">{b.passengers.length}</div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Total</div>
                        <div className="font-semibold">{currency(b.price_breakdown?.final_price)}</div>
                      </div>
                      <div className="flex gap-2">
                        {b.status === "confirmed" && (
                          <Button size="sm" variant="outline" onClick={() => downloadTicket(b)} data-testid={`download-${b.id}`} className="rounded-full">
                            <Download className="w-3.5 h-3.5 mr-1" /> Ticket
                          </Button>
                        )}
                        {b.status !== "cancelled" && (
                          <Button size="sm" variant="ghost" onClick={() => cancel(b)} data-testid={`cancel-${b.id}`} className="rounded-full text-destructive">
                            <X className="w-3.5 h-3.5 mr-1" /> Cancel
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display text-xl font-bold">Profile</h3>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Name</span><span className="font-medium">{user?.name}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Email</span><span className="font-medium truncate ml-2">{user?.email}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Role</span><span className="font-medium capitalize">{user?.role?.replace("_", " ")}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Member since</span><span className="font-medium">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
