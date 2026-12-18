import { useEffect, useState } from "react";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import api, { formatApiErrorDetail } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { CheckCircle2, User, Utensils, Luggage as LuggageIcon, TicketPercent, Wallet, ArrowRight } from "lucide-react";

const STEPS = ["Passengers", "Seats", "Extras", "Review & Pay"];
const MEAL_OPTIONS = ["No meal", "Veg meal", "Non-veg meal", "Vegan meal", "Jain meal"];

function currency(v) { return `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }

export default function BookingFlow() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const outboundId = params.get("flight_id");
  const returnId = params.get("return_flight_id");
  const adults = Number(params.get("adults") || 1);
  const children = Number(params.get("children") || 0);
  const infants = Number(params.get("infants") || 0);

  const [step, setStep] = useState(0);
  const [outbound, setOutbound] = useState(null);
  const [returnFlight, setReturnFlight] = useState(null);
  const [seatmap, setSeatmap] = useState(null);
  const [returnSeatmap, setReturnSeatmap] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bookingSessionId] = useState(() => `bs_${Math.random().toString(36).slice(2)}_${Date.now()}`);
  const [lockedSeats, setLockedSeats] = useState({}); // { flight_id: Set(seats) }
  const [lockCountdown, setLockCountdown] = useState(null);

  const [passengers, setPassengers] = useState(() => {
    const arr = [];
    for (let i = 0; i < adults; i++) arr.push({ first_name: "", last_name: "", type: "adult", gender: "M", dob: "", seat: "", return_seat: "", meal: "No meal", extra_baggage_kg: 0 });
    for (let i = 0; i < children; i++) arr.push({ first_name: "", last_name: "", type: "child", gender: "M", dob: "", seat: "", return_seat: "", meal: "No meal", extra_baggage_kg: 0 });
    for (let i = 0; i < infants; i++) arr.push({ first_name: "", last_name: "", type: "infant", gender: "M", dob: "", seat: "", return_seat: "", meal: "No meal", extra_baggage_kg: 0 });
    return arr;
  });

  const [contactEmail, setContactEmail] = useState(user?.email || "");
  const [contactPhone, setContactPhone] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [useWallet, setUseWallet] = useState(false);
  const [quote, setQuote] = useState(null);
  const [returnQuote, setReturnQuote] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedSeatIdx, setSelectedSeatIdx] = useState(0);

  useEffect(() => {
    if (!user) {
      navigate("/login", { state: { from: window.location.pathname + window.location.search } });
      return;
    }
    if (!outboundId) { navigate("/"); return; }
    Promise.all([
      api.get(`/flights/${outboundId}`),
      api.get(`/flights/${outboundId}/seatmap`),
      returnId ? api.get(`/flights/${returnId}`) : Promise.resolve(null),
      returnId ? api.get(`/flights/${returnId}/seatmap`) : Promise.resolve(null),
    ]).then(([f1, sm1, f2, sm2]) => {
      setOutbound(f1.data);
      setSeatmap(sm1.data);
      if (f2) setReturnFlight(f2.data);
      if (sm2) setReturnSeatmap(sm2.data);
    }).catch(() => toast.error("Couldn’t load this flight", {
      id: "booking-flight-load",
      description: "Return to flight search and choose another flight.",
    })).finally(() => setLoading(false));
  }, [outboundId, returnId, user, navigate]);

  const requote = async () => {
    if (!outbound) return;
    try {
      const { data } = await api.post("/flights/price-quote", {
        flight_id: outbound.id,
        adults, children, infants,
        coupon_code: appliedCoupon || null,
        use_wallet: useWallet,
      });
      setQuote(data.breakdown);
      if (data.coupon_error) toast.error(data.coupon_error);
      if (returnFlight) {
        const r = await api.post("/flights/price-quote", {
          flight_id: returnFlight.id, adults, children, infants,
          coupon_code: appliedCoupon || null, use_wallet: useWallet,
        });
        setReturnQuote(r.data.breakdown);
      }
    } catch {}
  };

  useEffect(() => { if (outbound) requote(); }, [outbound, returnFlight, appliedCoupon, useWallet]);

  const applyCoupon = () => {
    if (!couponCode.trim()) return;
    setAppliedCoupon(couponCode.trim().toUpperCase());
    toast.success("Coupon applied — quote refreshed");
  };
  const removeCoupon = () => { setAppliedCoupon(null); setCouponCode(""); };

  const updatePassenger = (idx, field, value) => {
    const copy = [...passengers];
    copy[idx] = { ...copy[idx], [field]: value };
    setPassengers(copy);
  };

  const assignSeat = async (label, isReturn = false) => {
    const targetFlightId = isReturn ? returnFlight?.id : outbound?.id;
    if (!targetFlightId) return;
    // release any previously held seat for this passenger on this flight
    const prev = isReturn ? passengers[selectedSeatIdx].return_seat : passengers[selectedSeatIdx].seat;
    if (prev && prev !== label) {
      api.delete("/seat-locks", { data: { flight_id: targetFlightId, seat: prev, booking_session_id: bookingSessionId } }).catch(() => {});
    }
    // acquire new lock
    try {
      const { data } = await api.post("/seat-locks", {
        flight_id: targetFlightId,
        seat: label,
        booking_session_id: bookingSessionId,
      });
      setLockCountdown(data.seconds_remaining);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Could not lock seat");
      return;
    }
    if (isReturn) updatePassenger(selectedSeatIdx, "return_seat", label);
    else updatePassenger(selectedSeatIdx, "seat", label);
  };

  // Poll seat locks every 8s
  useEffect(() => {
    if (!outbound) return;
    const fetchLocks = async () => {
      const ids = [outbound.id, returnFlight?.id].filter(Boolean);
      const results = await Promise.all(ids.map(id => api.get(`/flights/${id}/seat-locks`).then(r => [id, r.data.locked_seats]).catch(() => [id, []])));
      const map = {};
      results.forEach(([id, locks]) => {
        map[id] = new Set(locks.filter(l => l.booking_session_id !== bookingSessionId).map(l => l.seat));
      });
      setLockedSeats(map);
    };
    fetchLocks();
    const iv = setInterval(fetchLocks, 8000);
    return () => clearInterval(iv);
  }, [outbound, returnFlight, bookingSessionId]);

  // countdown ticker
  useEffect(() => {
    if (lockCountdown == null) return;
    const iv = setInterval(() => setLockCountdown(c => (c && c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(iv);
  }, [lockCountdown]);

  const canProceed = () => {
    if (step === 0) {
      return passengers.every(p => p.first_name.trim() && p.last_name.trim()) && contactEmail.trim();
    }
    return true;
  };

  const submitBooking = async () => {
    setSubmitting(true);
    try {
      const { data: booking } = await api.post("/bookings", {
        flight_id: outbound.id,
        return_flight_id: returnFlight?.id || null,
        passengers,
        contact_email: contactEmail,
        contact_phone: contactPhone,
        coupon_code: appliedCoupon,
        use_wallet: useWallet,
      });
      const { data: checkout } = await api.post("/payments/checkout", {
        booking_id: booking.id,
        origin_url: window.location.origin,
      });
      window.location.href = checkout.checkout_url;
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const combinedFinal = (quote?.final_price || 0) + (returnQuote?.final_price || 0);
  const combinedSavings = (quote?.total_savings || 0) + (returnQuote?.total_savings || 0);
  const combinedOriginal = (quote?.original_price || 0) + (returnQuote?.original_price || 0);

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Stepper */}
        <div className="flex items-center gap-2 mb-8" data-testid="booking-stepper">
          {STEPS.map((label, i) => (
            <div key={label} className="flex items-center gap-2 flex-1">
              <div className={`w-8 h-8 rounded-full grid place-items-center text-xs font-bold ${i <= step ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
                {i < step ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
              </div>
              <div className={`text-sm ${i === step ? "font-semibold" : "text-muted-foreground"}`}>{label}</div>
              {i < STEPS.length - 1 && <div className="flex-1 h-px bg-border" />}
            </div>
          ))}
        </div>

        {loading ? (
          <div className="space-y-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
        ) : (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              {step === 0 && (
                <PassengerStep
                  passengers={passengers}
                  updatePassenger={updatePassenger}
                  contactEmail={contactEmail}
                  contactPhone={contactPhone}
                  setContactEmail={setContactEmail}
                  setContactPhone={setContactPhone}
                />
              )}
              {step === 1 && (
                <SeatStep
                  passengers={passengers}
                  selectedSeatIdx={selectedSeatIdx}
                  setSelectedSeatIdx={setSelectedSeatIdx}
                  seatmap={seatmap}
                  returnSeatmap={returnSeatmap}
                  outbound={outbound}
                  returnFlight={returnFlight}
                  assignSeat={assignSeat}
                  lockedSeats={lockedSeats}
                  lockCountdown={lockCountdown}
                />
              )}
              {step === 2 && (
                <ExtrasStep passengers={passengers} updatePassenger={updatePassenger} />
              )}
              {step === 3 && (
                <ReviewStep
                  outbound={outbound}
                  returnFlight={returnFlight}
                  passengers={passengers}
                  quote={quote}
                  returnQuote={returnQuote}
                  couponCode={couponCode}
                  setCouponCode={setCouponCode}
                  applyCoupon={applyCoupon}
                  appliedCoupon={appliedCoupon}
                  removeCoupon={removeCoupon}
                  useWallet={useWallet}
                  setUseWallet={setUseWallet}
                  walletBalance={user?.wallet_balance || 0}
                />
              )}

              <div className="flex justify-between pt-4">
                <Button
                  variant="outline"
                  disabled={step === 0}
                  onClick={() => setStep(s => Math.max(0, s - 1))}
                  data-testid="booking-back"
                  className="rounded-full"
                >Back</Button>
                {step < STEPS.length - 1 ? (
                  <Button
                    disabled={!canProceed()}
                    onClick={() => setStep(s => s + 1)}
                    data-testid="booking-next"
                    className="rounded-full bg-primary hover:bg-primary/90"
                  >
                    Continue <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                ) : (
                  <Button
                    onClick={submitBooking}
                    disabled={submitting || !quote}
                    data-testid="booking-pay"
                    className="rounded-full bg-accent hover:bg-accent/90"
                  >
                    {submitting ? "Redirecting..." : `Pay ${currency(combinedFinal)}`}
                  </Button>
                )}
              </div>
            </div>

            {/* Summary sidebar */}
            <aside className="lg:col-span-1">
              <div className="sticky top-24 rounded-2xl border border-border bg-card p-5" data-testid="fare-summary">
                <div className="text-xs uppercase tracking-widest text-muted-foreground">Fare Summary</div>
                {outbound && (
                  <div className="mt-3">
                    <div className="text-xs text-muted-foreground">Outbound</div>
                    <div className="font-semibold">{outbound.source_code} → {outbound.destination_code}</div>
                    <div className="text-xs text-muted-foreground">{outbound.airline_name} · {outbound.flight_number}</div>
                  </div>
                )}
                {returnFlight && (
                  <div className="mt-3">
                    <div className="text-xs text-muted-foreground">Return</div>
                    <div className="font-semibold">{returnFlight.source_code} → {returnFlight.destination_code}</div>
                    <div className="text-xs text-muted-foreground">{returnFlight.airline_name} · {returnFlight.flight_number}</div>
                  </div>
                )}
                {quote && (
                  <div className="mt-4 pt-4 border-t border-border space-y-1 text-sm">
                    <div className="flex justify-between"><span>Base fare</span><span>{currency(quote.base_fare + (returnQuote?.base_fare || 0))}</span></div>
                    <div className="flex justify-between"><span>Tax + GST</span><span>{currency((quote.tax + quote.gst) + ((returnQuote?.tax || 0) + (returnQuote?.gst || 0)))}</span></div>
                    <div className="flex justify-between"><span>Convenience</span><span>{currency(quote.convenience_fee + (returnQuote?.convenience_fee || 0))}</span></div>
                    {combinedSavings > 0 && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                        <span>Savings</span><span>− {currency(combinedSavings)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-border font-bold text-base">
                      <span>Total</span><span className="text-primary">{currency(combinedFinal)}</span>
                    </div>
                    {combinedSavings > 0 && (
                      <div className="mt-2 text-xs px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 inline-block font-semibold">
                        You save {currency(combinedSavings)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

function PassengerStep({ passengers, updatePassenger, contactEmail, contactPhone, setContactEmail, setContactPhone }) {
  return (
    <>
      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-display font-bold text-xl flex items-center gap-2"><User className="w-4 h-4" /> Passenger details</h3>
        <div className="mt-4 space-y-4">
          {passengers.map((p, idx) => (
            <div key={idx} className="rounded-xl border border-border p-4" data-testid={`passenger-${idx}`}>
              <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
                Passenger {idx + 1} · <span className="capitalize">{p.type}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>First name</Label>
                  <Input value={p.first_name} onChange={(e) => updatePassenger(idx, "first_name", e.target.value)} data-testid={`pax-fname-${idx}`} className="h-10 rounded-xl mt-1" />
                </div>
                <div>
                  <Label>Last name</Label>
                  <Input value={p.last_name} onChange={(e) => updatePassenger(idx, "last_name", e.target.value)} data-testid={`pax-lname-${idx}`} className="h-10 rounded-xl mt-1" />
                </div>
                <div>
                  <Label>Gender</Label>
                  <Select value={p.gender} onValueChange={(v) => updatePassenger(idx, "gender", v)}>
                    <SelectTrigger className="h-10 rounded-xl mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent className="bg-popover">
                      <SelectItem value="M">Male</SelectItem>
                      <SelectItem value="F">Female</SelectItem>
                      <SelectItem value="O">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Date of birth</Label>
                  <Input type="date" value={p.dob} onChange={(e) => updatePassenger(idx, "dob", e.target.value)} className="h-10 rounded-xl mt-1" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-display font-bold text-xl">Contact details</h3>
        <div className="grid grid-cols-2 gap-3 mt-4">
          <div>
            <Label>Email</Label>
            <Input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} data-testid="contact-email" className="h-10 rounded-xl mt-1" />
          </div>
          <div>
            <Label>Phone</Label>
            <Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} data-testid="contact-phone" className="h-10 rounded-xl mt-1" />
          </div>
        </div>
      </div>
    </>
  );
}

function SeatGrid({ seatmap, flight, activePax, activeSeatField, passengers, assignSeat, lockedByOthers }) {
  if (!seatmap) return null;
  const rows = {};
  seatmap.seats.forEach(s => { (rows[s.row] = rows[s.row] || []).push(s); });
  const takenByOthers = new Set(
    passengers.map((p, i) => (i !== activePax ? p[activeSeatField] : null)).filter(Boolean)
  );

  return (
    <div>
      <div className="text-xs text-muted-foreground mb-2">
        {flight.source_code} → {flight.destination_code} · {flight.airline_name}
      </div>
      <div className="rounded-xl border border-border p-4 bg-secondary/30 max-h-[480px] overflow-auto">
        <div className="flex justify-center mb-3 text-[10px] text-muted-foreground">↑ Cockpit</div>
        <div className="space-y-1">
          {Object.keys(rows).sort((a, b) => Number(a) - Number(b)).map(row => (
            <div key={row} className="flex items-center justify-center gap-1">
              <div className="w-6 text-[10px] text-muted-foreground text-right">{row}</div>
              {rows[row].map((s, idx) => {
                const isTakenByOther = takenByOthers.has(s.label);
                const isLockedByOther = lockedByOthers?.has(s.label);
                const isMine = passengers[activePax][activeSeatField] === s.label;
                const disabled = s.status === "occupied" || isTakenByOther || isLockedByOther;
                const cls = disabled
                  ? isLockedByOther
                    ? "bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-not-allowed"
                    : "bg-muted/50 text-muted-foreground cursor-not-allowed"
                  : isMine
                    ? "bg-primary text-primary-foreground"
                    : s.class === "premium"
                      ? "bg-amber-500/20 border border-amber-500/50 hover:bg-amber-500/40"
                      : "bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/40";
                return (
                  <button
                    key={s.label}
                    disabled={disabled}
                    data-testid={`seat-${s.label}`}
                    onClick={() => assignSeat(s.label, activeSeatField === "return_seat")}
                    className={`w-7 h-7 rounded text-[10px] font-bold ${cls}`}
                    title={isLockedByOther ? "Locked by another traveler" : s.class === "premium" ? `Premium (+₹${s.extra_fee})` : ""}
                  >
                    {s.col}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex justify-center gap-3 mt-4 text-[10px] text-muted-foreground">
          <div className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-500/40 inline-block" /> Available</div>
          <div className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-500/50 inline-block" /> Premium</div>
          <div className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-primary inline-block" /> Yours</div>
          <div className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-rose-500/30 inline-block" /> Locked</div>
          <div className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-muted/60 inline-block" /> Taken</div>
        </div>
      </div>
    </div>
  );
}

function SeatStep({ passengers, selectedSeatIdx, setSelectedSeatIdx, seatmap, returnSeatmap, outbound, returnFlight, assignSeat, lockedSeats, lockCountdown }) {
  const mins = lockCountdown != null ? Math.floor(lockCountdown / 60) : null;
  const secs = lockCountdown != null ? String(lockCountdown % 60).padStart(2, "0") : null;
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-bold text-xl">Choose your seats</h3>
        {lockCountdown != null && lockCountdown > 0 && (
          <div className="text-xs px-3 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-mono font-semibold" data-testid="seat-lock-timer">
            Locked · {mins}:{secs}
          </div>
        )}
      </div>
      <div className="mt-4 flex gap-2 flex-wrap">
        {passengers.map((p, i) => (
          <button
            key={i}
            onClick={() => setSelectedSeatIdx(i)}
            data-testid={`seat-tab-${i}`}
            className={`px-3 py-1.5 rounded-full text-xs border ${selectedSeatIdx === i ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-secondary"}`}
          >
            {p.first_name || `P${i + 1}`} · {p.seat || "no seat"}{returnFlight ? ` / ${p.return_seat || "no seat"}` : ""}
          </button>
        ))}
      </div>
      <div className={`mt-6 grid ${returnFlight ? "md:grid-cols-2" : "grid-cols-1"} gap-6`}>
        <SeatGrid seatmap={seatmap} flight={outbound} activePax={selectedSeatIdx} activeSeatField="seat" passengers={passengers} assignSeat={assignSeat} lockedByOthers={lockedSeats?.[outbound?.id]} />
        {returnFlight && (
          <SeatGrid seatmap={returnSeatmap} flight={returnFlight} activePax={selectedSeatIdx} activeSeatField="return_seat" passengers={passengers} assignSeat={assignSeat} lockedByOthers={lockedSeats?.[returnFlight?.id]} />
        )}
      </div>
    </div>
  );
}

function ExtrasStep({ passengers, updatePassenger }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-display font-bold text-xl flex items-center gap-2"><Utensils className="w-4 h-4" /> Meals & extras</h3>
      <div className="mt-4 space-y-4">
        {passengers.map((p, idx) => (
          <div key={idx} className="rounded-xl border border-border p-4 grid grid-cols-1 md:grid-cols-3 gap-3" data-testid={`extras-${idx}`}>
            <div className="md:col-span-1">
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Passenger {idx + 1}</div>
              <div className="font-semibold mt-1">{p.first_name || `P${idx + 1}`} {p.last_name}</div>
            </div>
            <div>
              <Label>Meal preference</Label>
              <Select value={p.meal} onValueChange={(v) => updatePassenger(idx, "meal", v)}>
                <SelectTrigger className="h-10 rounded-xl mt-1" data-testid={`meal-${idx}`}><SelectValue /></SelectTrigger>
                <SelectContent className="bg-popover">
                  {MEAL_OPTIONS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="flex items-center gap-1"><LuggageIcon className="w-3 h-3" /> Extra baggage (kg)</Label>
              <Input type="number" min={0} max={30} value={p.extra_baggage_kg} onChange={(e) => updatePassenger(idx, "extra_baggage_kg", Number(e.target.value))} data-testid={`baggage-${idx}`} className="h-10 rounded-xl mt-1" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReviewStep({ outbound, returnFlight, passengers, quote, returnQuote, couponCode, setCouponCode, applyCoupon, appliedCoupon, removeCoupon, useWallet, setUseWallet, walletBalance }) {
  return (
    <>
      <div className="rounded-2xl border border-border bg-card p-5" data-testid="review-passengers">
        <h3 className="font-display font-bold text-xl">Review passengers</h3>
        <ul className="mt-3 divide-y divide-border">
          {passengers.map((p, i) => (
            <li key={i} className="py-2 flex justify-between text-sm">
              <span>{i + 1}. {p.first_name} {p.last_name} <span className="text-muted-foreground">· {p.type}</span></span>
              <span className="text-muted-foreground">Seat {p.seat || "—"}{returnFlight ? ` / ${p.return_seat || "—"}` : ""} · {p.meal}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-display font-bold text-xl flex items-center gap-2"><TicketPercent className="w-4 h-4" /> Apply coupon</h3>
        {appliedCoupon ? (
          <div className="mt-3 flex items-center justify-between bg-emerald-500/10 rounded-xl px-4 py-3">
            <div className="text-sm">
              <span className="font-mono font-bold">{appliedCoupon}</span> applied
            </div>
            <button onClick={removeCoupon} data-testid="remove-coupon" className="text-xs text-destructive hover:underline">Remove</button>
          </div>
        ) : (
          <div className="mt-3 flex gap-2">
            <Input placeholder="Enter code (e.g., WELCOME500)" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} data-testid="coupon-input" className="h-10 rounded-xl" />
            <Button onClick={applyCoupon} data-testid="apply-coupon" className="rounded-full">Apply</Button>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-xl flex items-center gap-2"><Wallet className="w-4 h-4" /> Use SkyBook wallet</h3>
            <div className="text-xs text-muted-foreground mt-1">Balance: {currency(walletBalance)}</div>
          </div>
          <Switch checked={useWallet} onCheckedChange={setUseWallet} data-testid="use-wallet-toggle" />
        </div>
      </div>

      {quote && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="font-display font-bold text-xl">Fare breakdown</h3>
          <ul className="mt-3 text-sm space-y-1">
            <li className="flex justify-between"><span>Base fare</span><span>{currency(quote.base_fare + (returnQuote?.base_fare || 0))}</span></li>
            <li className="flex justify-between"><span>Taxes</span><span>{currency(quote.tax + (returnQuote?.tax || 0))}</span></li>
            <li className="flex justify-between"><span>GST</span><span>{currency(quote.gst + (returnQuote?.gst || 0))}</span></li>
            <li className="flex justify-between"><span>Convenience fee</span><span>{currency(quote.convenience_fee + (returnQuote?.convenience_fee || 0))}</span></li>
            {(quote.auto_discounts || []).map(d => (
              <li key={d.code} className="flex justify-between text-emerald-600 dark:text-emerald-400"><span>{d.label}</span><span>− {currency(d.amount)}</span></li>
            ))}
            {quote.coupon && <li className="flex justify-between text-emerald-600 dark:text-emerald-400"><span>{quote.coupon.title}</span><span>− {currency(quote.coupon_discount + (returnQuote?.coupon_discount || 0))}</span></li>}
            {quote.wallet_used > 0 && <li className="flex justify-between text-emerald-600 dark:text-emerald-400"><span>Wallet used</span><span>− {currency(quote.wallet_used + (returnQuote?.wallet_used || 0))}</span></li>}
            <li className="flex justify-between pt-2 border-t border-border font-bold">
              <span>Total</span><span className="text-primary">{currency(quote.final_price + (returnQuote?.final_price || 0))}</span>
            </li>
          </ul>
        </div>
      )}
    </>
  );
}
