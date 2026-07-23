import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronDown, Plane, Utensils, Luggage, Star, RefreshCw } from "lucide-react";

function fmt(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}
function durationLabel(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}
function currency(v) {
  return `₹${Number(v).toLocaleString("en-IN")}`;
}

const BADGE_STYLES = {
  "Cheapest": "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  "Fastest": "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
  "Best Rated": "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  "Recommended": "bg-primary/15 text-primary border-primary/30",
  "Flash Sale": "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
  "Weekend Deal": "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30",
};

export default function FlightCard({ flight, index = 0 }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const badges = flight.badges || [];
  const preview = flight.price_preview || {};

  const handleSelect = (e) => {
    e.stopPropagation();
    const qs = new URLSearchParams({
      flight_id: flight.id,
      adults: params.get("adults") || "1",
      children: params.get("children") || "0",
      infants: params.get("infants") || "0",
    });
    navigate(`/book?${qs.toString()}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.03 }}
      whileHover={{ y: -2 }}
      className="rounded-2xl border border-border bg-card shadow-sm hover:shadow-lg hover:border-primary/40 transition-[box-shadow,border-color]"
      data-testid={`flight-card-${flight.id}`}
    >
      <div className="p-5 md:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        {/* Airline */}
        <div className="md:col-span-3 flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-xl grid place-items-center font-display font-bold text-white shadow-md"
            style={{ backgroundColor: flight.airline_color }}
          >
            {flight.airline_code}
          </div>
          <div>
            <div className="font-semibold text-sm">{flight.airline_name}</div>
            <div className="text-xs text-muted-foreground">{flight.flight_number} · {flight.aircraft}</div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
              <Star className="w-3 h-3 fill-amber-500 stroke-amber-500" />
              {flight.airline_rating.toFixed(1)}
            </div>
          </div>
        </div>

        {/* Route + times */}
        <div className="md:col-span-5 grid grid-cols-3 items-center">
          <div className="text-left">
            <div className="text-2xl font-display font-bold tracking-tight">{fmt(flight.departure_time)}</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {flight.source_code} · {flight.source_city}
            </div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-widest">T{flight.terminal_source.replace("T", "")}</div>
          </div>
          <div className="flex flex-col items-center">
            <div className="text-xs text-muted-foreground">{durationLabel(flight.duration_minutes)}</div>
            <div className="w-full my-1 h-px bg-gradient-to-r from-transparent via-border to-transparent relative">
              <Plane className="w-3.5 h-3.5 absolute left-1/2 -translate-x-1/2 -top-1.5 text-primary" />
            </div>
            <div className="text-[11px] text-muted-foreground">
              {flight.stops === 0 ? "Non-stop" : `${flight.stops} stop${flight.stops > 1 ? "s" : ""}${flight.layover_city ? ` · via ${flight.layover_city}` : ""}`}
            </div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-display font-bold tracking-tight">{fmt(flight.arrival_time)}</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {flight.destination_code} · {flight.destination_city}
            </div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-widest">T{flight.terminal_destination.replace("T", "")}</div>
          </div>
        </div>

        {/* Price */}
        <div className="md:col-span-4 flex flex-col md:items-end gap-2">
          {preview.total_savings > 0 && (
            <div className="text-xs text-muted-foreground line-through">{currency(preview.original_price)}</div>
          )}
          <div className="flex items-baseline gap-2">
            <div className="text-3xl font-display font-bold tracking-tight text-primary">
              {currency(preview.final_price ?? flight.base_fare)}
            </div>
            <div className="text-[11px] text-muted-foreground">/ adult</div>
          </div>
          {preview.total_savings > 0 && (
            <div className="text-xs px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold" data-testid="savings-pill">
              You save {currency(preview.total_savings)}
            </div>
          )}
          <Button
            data-testid={`select-flight-${flight.id}`}
            onClick={handleSelect}
            className="rounded-full bg-primary hover:bg-primary/90 text-primary-foreground px-6"
          >
            Select
          </Button>
        </div>
      </div>

      {/* Badges + meta strip */}
      <div className="px-5 md:px-6 pb-4 flex flex-wrap items-center gap-2">
        {badges.map((b) => (
          <span
            key={b}
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${BADGE_STYLES[b] || "bg-secondary text-secondary-foreground border-border"}`}
            data-testid={`badge-${b.toLowerCase().replace(/\s+/g, "-")}`}
          >
            {b}
          </span>
        ))}
        <div className="text-[11px] text-muted-foreground flex items-center gap-3 ml-auto">
          {flight.meals_included && <span className="flex items-center gap-1"><Utensils className="w-3 h-3" /> Meal</span>}
          <span className="flex items-center gap-1"><Luggage className="w-3 h-3" /> {flight.baggage_kg}kg</span>
          <span className={`flex items-center gap-1 ${flight.refundable ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
            <RefreshCw className="w-3 h-3" /> {flight.refundable ? "Refundable" : "Non-refundable"}
          </span>
          <button
            data-testid={`toggle-details-${flight.id}`}
            onClick={() => setOpen((o) => !o)}
            className="ml-2 inline-flex items-center gap-1 text-primary hover:underline"
          >
            {open ? "Hide" : "View"} details <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="border-t border-border overflow-hidden"
          >
            <div className="p-5 md:p-6 grid md:grid-cols-2 gap-6 bg-secondary/40">
              <div>
                <h4 className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Fare Breakdown</h4>
                <ul className="text-sm space-y-1">
                  <li className="flex justify-between"><span>Base fare</span><span>{currency(flight.base_fare)}</span></li>
                  <li className="flex justify-between"><span>Taxes</span><span>{currency(flight.tax)}</span></li>
                  <li className="flex justify-between"><span>Convenience fee</span><span>{currency(flight.convenience_fee)}</span></li>
                  {(preview.auto_discounts || []).map((d) => (
                    <li key={d.code} className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>{d.label}</span><span>− {currency(d.amount)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between pt-2 border-t border-border font-semibold">
                    <span>Total</span><span>{currency(preview.final_price ?? flight.base_fare)}</span>
                  </li>
                </ul>
              </div>
              <div>
                <h4 className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Baggage & Cabin</h4>
                <div className="text-sm space-y-1">
                  <div>Cabin class: <span className="font-semibold capitalize">{flight.cabin_class.replace("_", " ")}</span></div>
                  <div>Check-in baggage: {flight.baggage_kg} kg</div>
                  <div>Cabin baggage: {flight.cabin_baggage_kg} kg</div>
                  <div>Available seats: {flight.available_seats} / {flight.total_seats}</div>
                  <div>Aircraft: {flight.aircraft}</div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
