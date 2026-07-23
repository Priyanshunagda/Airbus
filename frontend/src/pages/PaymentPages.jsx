import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { CheckCircle2, XCircle, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PaymentSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const bookingId = params.get("booking_id");
  const [status, setStatus] = useState("polling");
  const [booking, setBooking] = useState(null);
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const { data } = await api.get(`/payments/status/${sessionId}`);
        if (cancelled) return;
        if (data.payment_status === "paid") {
          setStatus("paid");
          if (bookingId) {
            try {
              const b = await api.get(`/bookings/${bookingId}`);
              setBooking(b.data);
            } catch {}
          }
          return;
        }
        if (data.payment_status === "expired" || data.payment_status === "failed") {
          setStatus("failed");
          return;
        }
      } catch {}
      setAttempts(a => a + 1);
    };
    const iv = setInterval(poll, 2000);
    poll();
    return () => { cancelled = true; clearInterval(iv); };
  }, [sessionId, bookingId]);

  useEffect(() => {
    if (attempts > 15 && status === "polling") setStatus("timeout");
  }, [attempts, status]);

  const downloadTicket = async () => {
    if (!bookingId) return;
    const token = localStorage.getItem("skybook_token");
    const url = `${process.env.REACT_APP_BACKEND_URL}/api/bookings/${bookingId}/ticket`;
    const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) return;
    const blob = await resp.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `SkyBook_${booking?.pnr || "ticket"}.pdf`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-xl mx-auto px-6 py-16">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-border bg-card p-10 text-center">
          {status === "polling" && (
            <>
              <Loader2 className="w-14 h-14 text-primary mx-auto animate-spin" />
              <h1 className="font-display text-3xl font-bold mt-4">Confirming payment...</h1>
              <p className="text-muted-foreground mt-2 text-sm">Hold tight, this usually takes a few seconds.</p>
            </>
          )}
          {status === "paid" && (
            <div data-testid="payment-success">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 grid place-items-center mx-auto">
                <CheckCircle2 className="w-10 h-10 text-emerald-500" />
              </div>
              <h1 className="font-display text-3xl font-bold mt-4">Booking confirmed!</h1>
              <p className="text-muted-foreground mt-2">Your ticket has been issued. A confirmation has been sent (MOCKED) to your email.</p>
              {booking && (
                <div className="mt-6 p-4 rounded-2xl bg-secondary text-left text-sm space-y-1">
                  <div>PNR: <span className="font-mono font-bold">{booking.pnr}</span></div>
                  <div>Booking ID: <span className="font-mono">{booking.id.slice(0, 8).toUpperCase()}</span></div>
                  <div>Status: <span className="text-emerald-600 dark:text-emerald-400 font-semibold capitalize">{booking.status}</span></div>
                </div>
              )}
              <div className="mt-6 flex gap-3 justify-center">
                <Button onClick={downloadTicket} className="rounded-full" data-testid="download-ticket">
                  <Download className="w-4 h-4 mr-2" /> Download ticket
                </Button>
                <Link to="/dashboard"><Button variant="outline" className="rounded-full">Go to dashboard</Button></Link>
              </div>
            </div>
          )}
          {(status === "failed" || status === "timeout") && (
            <div data-testid="payment-failed">
              <div className="w-16 h-16 rounded-full bg-destructive/10 grid place-items-center mx-auto">
                <XCircle className="w-10 h-10 text-destructive" />
              </div>
              <h1 className="font-display text-3xl font-bold mt-4">Payment issue</h1>
              <p className="text-muted-foreground mt-2">{status === "timeout" ? "Confirmation taking longer than expected." : "Payment did not complete."}</p>
              <div className="mt-6 flex gap-3 justify-center">
                <Link to="/dashboard"><Button variant="outline" className="rounded-full">Go to bookings</Button></Link>
                <Link to="/"><Button className="rounded-full">Search again</Button></Link>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}

export function PaymentCancel() {
  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-xl mx-auto px-6 py-16">
        <div className="rounded-3xl border border-border bg-card p-10 text-center" data-testid="payment-cancel">
          <div className="w-16 h-16 rounded-full bg-amber-500/10 grid place-items-center mx-auto">
            <XCircle className="w-10 h-10 text-amber-500" />
          </div>
          <h1 className="font-display text-3xl font-bold mt-4">Payment cancelled</h1>
          <p className="text-muted-foreground mt-2">No worries — your booking is still saved. You can pay later from your dashboard.</p>
          <div className="mt-6 flex gap-3 justify-center">
            <Link to="/dashboard"><Button variant="outline" className="rounded-full">Go to bookings</Button></Link>
            <Link to="/"><Button className="rounded-full">Search flights</Button></Link>
          </div>
        </div>
      </div>
    </div>
  );
}
