import { useCallback, useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import api, { formatApiErrorDetail } from "@/lib/api";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Wallet, Ticket, Bell, Plane, Download, X, RefreshCcw } from "lucide-react";
import { Link } from "react-router-dom";

function currency(v) { return `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }

export default function CustomerDashboard() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refundOpen, setRefundOpen] = useState(null); // booking obj
  const [refundReason, setRefundReason] = useState("");
  const [refundRequests, setRefundRequests] = useState([]);

  const load = useCallback((signal) => {
    setLoading(true);
    Promise.all([
      api.get("/bookings", { signal }),
      api.get("/refund-requests/my", { signal }).catch(() => ({ data: [] })),
    ]).then(([b, r]) => {
      if (signal?.aborted) return;
      setBookings(b.data);
      setRefundRequests(r.data);
    }).catch((error) => {
      if (!signal?.aborted) toast.error("Couldn’t load your bookings", { description: formatApiErrorDetail(error.response?.data?.detail) });
    }).finally(() => { if (!signal?.aborted) setLoading(false); });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const submitRefund = async () => {
    if (!refundOpen || refundReason.trim().length < 3) return;
    try {
      await api.post("/refund-requests", { booking_id: refundOpen.id, reason: refundReason });
      toast.success("Refund request submitted", {
        description: "You can track its status in your dashboard.",
      });
      setRefundOpen(null); setRefundReason("");
      load();
    } catch (error) {
      toast.error("Couldn’t submit your refund request", {
        description: formatApiErrorDetail(error.response?.data?.detail),
      });
    }
  };

  const refundStatusFor = (bookingId) => refundRequests.find(r => r.booking_id === bookingId);

  const cancel = async (b) => {
    if (!confirm(`Cancel booking ${b.pnr}? A refund (85% for paid bookings) will be credited to your wallet.`)) return;
    try {
      const { data } = await api.post(`/bookings/${b.id}/cancel`);
      toast.success("Booking cancelled", {
        description: data.refund_amount ? `${currency(data.refund_amount)} was refunded to your wallet.` : undefined,
      });
      load();
    } catch (error) {
      toast.error("Couldn’t cancel your booking", {
        description: formatApiErrorDetail(error.response?.data?.detail),
      });
    }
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
                        {b.status === "confirmed" && !refundStatusFor(b.id) && (
                          <Button size="sm" variant="outline" onClick={() => setRefundOpen(b)} data-testid={`refund-${b.id}`} className="rounded-full">
                            <RefreshCcw className="w-3.5 h-3.5 mr-1" /> Refund
                          </Button>
                        )}
                        {refundStatusFor(b.id) && (
                          <span className={`text-xs px-2 py-1 rounded-full font-semibold uppercase tracking-widest ${
                            refundStatusFor(b.id).status === "pending" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" :
                            refundStatusFor(b.id).status === "approved" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" :
                            "bg-rose-500/15 text-rose-500"
                          }`} data-testid={`refund-status-${b.id}`}>
                            Refund {refundStatusFor(b.id).status}
                          </span>
                        )}
                        {b.status === "pending_payment" && (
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

      {/* Refund request dialog */}
      <Dialog open={!!refundOpen} onOpenChange={(o) => !o && setRefundOpen(null)}>
        <DialogContent className="bg-popover">
          <DialogHeader>
            <DialogTitle>Request refund · PNR {refundOpen?.pnr}</DialogTitle>
          </DialogHeader>
          <div className="text-sm text-muted-foreground">
            Paid: <span className="font-semibold text-foreground">{currency(refundOpen?.price_breakdown?.final_price)}</span>
            <p className="mt-2">Our support team will review your request within 24 hours. Approved refunds are credited to your SkyBook wallet.</p>
          </div>
          <div>
            <label className="text-sm font-medium">Reason (helps our team decide faster)</label>
            <Textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} rows={4} data-testid="refund-reason" className="mt-2 rounded-xl" placeholder="e.g., Schedule conflict, medical emergency..." />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundOpen(null)} className="rounded-full">Cancel</Button>
            <Button onClick={submitRefund} disabled={refundReason.trim().length < 3} data-testid="submit-refund" className="rounded-full">Submit request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
