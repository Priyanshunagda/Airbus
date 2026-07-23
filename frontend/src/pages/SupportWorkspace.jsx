import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import api, { formatApiErrorDetail } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { CheckCircle2, XCircle, MessageSquare, Send, LifeBuoy, DollarSign, Clock } from "lucide-react";

function currency(v) { return `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }

export default function SupportWorkspace() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [requests, setRequests] = useState([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(null); // active refund request

  const loadDashboard = () => {
    api.get("/support/dashboard").then(r => setDashboard(r.data)).catch(() => {});
  };
  const loadRequests = (status) => {
    setLoading(true);
    api.get(`/support/refund-requests${status !== "all" ? `?status=${status}` : ""}`)
      .then(r => setRequests(r.data))
      .finally(() => setLoading(false));
  };
  useEffect(() => { loadDashboard(); }, []);
  useEffect(() => { loadRequests(filter); }, [filter]);

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Support console</div>
          <h1 className="font-display text-3xl md:text-4xl font-bold" data-testid="support-title">
            <LifeBuoy className="w-8 h-8 inline mr-2 text-primary" />
            Refund queue & traveler messages
          </h1>
          <p className="text-muted-foreground mt-1">Signed in as <span className="capitalize font-medium">{user?.role?.replace("_", " ")}</span></p>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Pending", value: dashboard?.pending_requests ?? "—", icon: Clock, tone: "bg-amber-500/10 text-amber-500" },
            { label: "Approved", value: dashboard?.approved_requests ?? "—", icon: CheckCircle2, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
            { label: "Rejected", value: dashboard?.rejected_requests ?? "—", icon: XCircle, tone: "bg-rose-500/10 text-rose-500" },
            { label: "Total refunded", value: dashboard ? currency(dashboard.total_refunded) : "—", icon: DollarSign, tone: "bg-primary/10 text-primary" },
          ].map(k => (
            <div key={k.label} className="rounded-2xl border border-border bg-card p-5" data-testid={`support-kpi-${k.label.toLowerCase()}`}>
              <div className={`w-10 h-10 rounded-xl ${k.tone} grid place-items-center mb-3`}><k.icon className="w-5 h-5" /></div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">{k.label}</div>
              <div className="text-2xl font-display font-bold mt-1">{k.value}</div>
            </div>
          ))}
        </div>

        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList className="bg-card border border-border">
            <TabsTrigger value="pending" data-testid="tab-pending">Pending</TabsTrigger>
            <TabsTrigger value="approved" data-testid="tab-approved">Approved</TabsTrigger>
            <TabsTrigger value="rejected" data-testid="tab-rejected">Rejected</TabsTrigger>
            <TabsTrigger value="all" data-testid="tab-all">All</TabsTrigger>
          </TabsList>
          <TabsContent value={filter} className="mt-4">
            {loading ? (
              <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
            ) : requests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground" data-testid="empty-support">
                No refund requests in this bucket.
              </div>
            ) : (
              <ul className="space-y-3">
                {requests.map(r => (
                  <li key={r.id} className="rounded-2xl border border-border bg-card p-5" data-testid={`req-${r.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex-1 min-w-[220px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-lg">{r.pnr}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-semibold tracking-widest ${
                            r.status === "pending" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" :
                            r.status === "approved" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" :
                            "bg-rose-500/15 text-rose-500"
                          }`}>{r.status}</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">{r.user_name} · {r.user_email}</div>
                        <div className="text-sm mt-2 line-clamp-2">{r.reason}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-muted-foreground">Paid</div>
                        <div className="font-semibold">{currency(r.amount_paid)}</div>
                        <div className="text-xs text-muted-foreground mt-2">Requested refund</div>
                        <div className="font-semibold text-primary">{currency(r.requested_amount)}</div>
                        {r.approved_amount !== null && r.status === "approved" && (
                          <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">Approved: {currency(r.approved_amount)}</div>
                        )}
                      </div>
                      <div className="w-full md:w-auto flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => setActive(r)} data-testid={`view-${r.id}`} className="rounded-full">
                          <MessageSquare className="w-3.5 h-3.5 mr-1" /> View / act
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>

        {active && (
          <RefundDetailDialog
            request={active}
            onClose={() => setActive(null)}
            onDecided={() => { setActive(null); loadDashboard(); loadRequests(filter); }}
          />
        )}
      </div>
    </div>
  );
}

function RefundDetailDialog({ request, onClose, onDecided }) {
  const [refundAmount, setRefundAmount] = useState(request.requested_amount);
  const [note, setNote] = useState("");
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/support/messages/${request.booking_id}`).then(r => setMessages(r.data)).catch(() => {});
  }, [request.booking_id]);

  const decide = async (approve) => {
    setBusy(true);
    try {
      await api.post(`/support/refund-requests/${request.id}/decision`, {
        approve,
        refund_amount: Number(refundAmount || 0),
        note,
      });
      toast.success(approve ? "Refund approved & credited to wallet" : "Request rejected");
      onDecided();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    } finally { setBusy(false); }
  };

  const sendMessage = async () => {
    if (!newMsg.trim()) return;
    try {
      const { data } = await api.post("/support/messages", { booking_id: request.booking_id, body: newMsg });
      setMessages(m => [...m, data]);
      setNewMsg("");
    } catch (e) { toast.error("Send failed"); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-popover max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Refund · <span className="font-mono">{request.pnr}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-semibold tracking-widest ${
              request.status === "pending" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" :
              request.status === "approved" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" :
              "bg-rose-500/15 text-rose-500"
            }`}>{request.status}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="text-sm space-y-2">
          <div><span className="text-muted-foreground">Customer:</span> {request.user_name} ({request.user_email})</div>
          <div><span className="text-muted-foreground">Reason:</span> {request.reason}</div>
          <div><span className="text-muted-foreground">Paid:</span> {currency(request.amount_paid)}</div>
        </div>

        {request.status === "pending" && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <Label>Refund amount (₹)</Label>
              <Input type="number" min={0} max={request.amount_paid} value={refundAmount} onChange={e => setRefundAmount(e.target.value)} data-testid="refund-amount" className="h-10 rounded-xl mt-1" />
            </div>
            <div className="col-span-2">
              <Label>Note to traveler (sent via email)</Label>
              <Textarea value={note} onChange={e => setNote(e.target.value)} data-testid="refund-note" className="rounded-xl mt-1" rows={3} />
            </div>
          </div>
        )}

        {request.status === "pending" && (
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => decide(false)} disabled={busy} data-testid="reject-btn" className="rounded-full">Reject</Button>
            <Button onClick={() => decide(true)} disabled={busy} data-testid="approve-btn" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white">Approve refund</Button>
          </DialogFooter>
        )}

        <div className="border-t border-border pt-4 mt-2">
          <h4 className="font-semibold text-sm flex items-center gap-1"><MessageSquare className="w-4 h-4" /> Messages</h4>
          <div className="mt-3 max-h-56 overflow-auto space-y-2" data-testid="msg-thread">
            {messages.length === 0 && <div className="text-xs text-muted-foreground">No messages yet.</div>}
            {messages.map(m => (
              <div key={m.id} className={`rounded-xl px-3 py-2 text-sm ${m.author_role === "customer" ? "bg-secondary" : "bg-primary/10"}`}>
                <div className="text-[10px] text-muted-foreground uppercase tracking-widest">{m.author_name} · {m.author_role}</div>
                <div>{m.body}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <Input value={newMsg} onChange={e => setNewMsg(e.target.value)} placeholder="Message traveler..." data-testid="msg-input" className="h-10 rounded-xl" />
            <Button onClick={sendMessage} data-testid="send-msg" className="rounded-full"><Send className="w-4 h-4" /></Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
