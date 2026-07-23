import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import FlightCard from "@/components/FlightCard";
import api from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { ArrowRight, ArrowLeft } from "lucide-react";

function currency(v) { return `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`; }

export default function RoundTripResults() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const source = (params.get("source") || "DEL").toUpperCase();
  const destination = (params.get("destination") || "BOM").toUpperCase();
  const depDate = params.get("departure_date") || new Date().toISOString().slice(0, 10);
  const retDate = params.get("return_date") || depDate;
  const cabin = params.get("cabin_class") || "economy";
  const adults = Number(params.get("adults") || 1);
  const children = Number(params.get("children") || 0);
  const infants = Number(params.get("infants") || 0);

  const [outbound, setOutbound] = useState([]);
  const [returnFlights, setReturnFlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedOutbound, setSelectedOutbound] = useState(null);
  const [selectedReturn, setSelectedReturn] = useState(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.post("/flights/search", {
        source, destination, departure_date: depDate,
        cabin_class: cabin, adults, children, infants,
        sort_by: "recommended",
      }),
      api.post("/flights/search", {
        source: destination, destination: source, departure_date: retDate,
        cabin_class: cabin, adults, children, infants,
        sort_by: "recommended",
      }),
    ]).then(([r1, r2]) => {
      setOutbound(r1.data.flights);
      setReturnFlights(r2.data.flights);
    }).finally(() => setLoading(false));
  }, [source, destination, depDate, retDate, cabin, adults, children, infants]);

  const combined = useMemo(() => {
    if (!selectedOutbound || !selectedReturn) return null;
    const out = selectedOutbound.price_preview;
    const ret = selectedReturn.price_preview;
    return {
      original: (out?.original_price || 0) + (ret?.original_price || 0),
      final: (out?.final_price || 0) + (ret?.final_price || 0),
      savings: (out?.total_savings || 0) + (ret?.total_savings || 0),
    };
  }, [selectedOutbound, selectedReturn]);

  const proceed = () => {
    if (!selectedOutbound || !selectedReturn) return;
    const qs = new URLSearchParams({
      flight_id: selectedOutbound.id,
      return_flight_id: selectedReturn.id,
      adults: String(adults),
      children: String(children),
      infants: String(infants),
    });
    navigate(`/book?${qs.toString()}`);
  };

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Round trip</div>
          <h1 className="font-display font-bold text-3xl mt-1">
            {source} <ArrowRight className="w-6 h-6 inline mx-2 text-primary" /> {destination}
            <ArrowLeft className="w-6 h-6 inline mx-2 text-accent" /> {source}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">Pick one outbound and one return flight to combine.</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <FlightList
            label="Outbound"
            direction={`${source} → ${destination}`}
            date={depDate}
            flights={outbound}
            loading={loading}
            selected={selectedOutbound}
            onSelect={setSelectedOutbound}
            testid="outbound-list"
          />
          <FlightList
            label="Return"
            direction={`${destination} → ${source}`}
            date={retDate}
            flights={returnFlights}
            loading={loading}
            selected={selectedReturn}
            onSelect={setSelectedReturn}
            testid="return-list"
          />
        </div>

        {/* Combined summary sticky bar */}
        {(selectedOutbound || selectedReturn) && (
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 rounded-2xl glass-card px-6 py-3 shadow-2xl flex items-center gap-5"
            data-testid="combined-summary"
          >
            <div className="text-sm">
              <div className="text-xs text-muted-foreground">
                {selectedOutbound ? `Outbound: ${selectedOutbound.airline_code} ${selectedOutbound.flight_number}` : "Pick outbound"}
                {" · "}
                {selectedReturn ? `Return: ${selectedReturn.airline_code} ${selectedReturn.flight_number}` : "Pick return"}
              </div>
              {combined && (
                <>
                  <div className="text-xs line-through text-muted-foreground">{currency(combined.original)}</div>
                  <div className="text-2xl font-display font-bold text-primary">{currency(combined.final)}</div>
                  {combined.savings > 0 && <div className="text-xs text-emerald-600 dark:text-emerald-400">You save {currency(combined.savings)}</div>}
                </>
              )}
            </div>
            <Button
              disabled={!selectedOutbound || !selectedReturn}
              onClick={proceed}
              data-testid="proceed-book"
              className="rounded-full bg-accent hover:bg-accent/90 h-11 px-6"
            >
              Continue <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </motion.div>
        )}
      </div>
    </div>
  );
}

function FlightList({ label, direction, date, flights, loading, selected, onSelect, testid }) {
  return (
    <div data-testid={testid}>
      <div className="sticky top-16 z-20 bg-secondary/30 backdrop-blur-md py-3 mb-3 border-b border-border">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
        <div className="font-display text-xl font-bold">{direction}</div>
        <div className="text-xs text-muted-foreground">{date} · {loading ? "..." : `${flights.length} options`}</div>
      </div>
      <div className="space-y-3 max-h-[70vh] overflow-auto pr-2">
        {loading ? (
          [...Array(3)].map((_, i) => <Skeleton key={i} className="h-40 rounded-2xl" />)
        ) : flights.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No flights available.</div>
        ) : (
          flights.map((f, i) => (
            <div
              key={f.id}
              onClick={() => onSelect(f)}
              className={`cursor-pointer transition-all ${selected?.id === f.id ? "ring-2 ring-primary ring-offset-2 ring-offset-background rounded-2xl" : ""}`}
              data-testid={`rt-flight-${f.id}`}
            >
              <FlightCard flight={f} index={i} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
