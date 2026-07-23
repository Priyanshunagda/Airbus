import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import FlightCard from "@/components/FlightCard";
import FlightSearchWidget from "@/components/FlightSearchWidget";
import api from "@/lib/api";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Sparkles, SlidersHorizontal } from "lucide-react";

const SORT_TABS = [
  { id: "recommended", label: "Recommended" },
  { id: "cheapest", label: "Cheapest" },
  { id: "fastest", label: "Fastest" },
  { id: "earliest", label: "Earliest" },
];

const TIME_BUCKETS = [
  { id: "early_morning", label: "Before 6am" },
  { id: "morning", label: "6am – 12pm" },
  { id: "afternoon", label: "12pm – 5pm" },
  { id: "evening", label: "5pm – 9pm" },
  { id: "night", label: "After 9pm" },
];

export default function FlightResults() {
  const [params] = useSearchParams();
  const [flights, setFlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [airlines, setAirlines] = useState([]);
  const [sort, setSort] = useState("recommended");
  const [maxPrice, setMaxPrice] = useState(100000);
  const [selectedAirlines, setSelectedAirlines] = useState([]);
  const [stops, setStops] = useState(null);
  const [refundable, setRefundable] = useState(null);
  const [timeBucket, setTimeBucket] = useState(null);
  const [showFilters, setShowFilters] = useState(true);

  const searchBody = useMemo(() => ({
    source: (params.get("source") || "DEL").toUpperCase(),
    destination: (params.get("destination") || "BOM").toUpperCase(),
    departure_date: params.get("departure_date") || new Date().toISOString().slice(0, 10),
    return_date: params.get("return_date") || null,
    trip_type: params.get("trip_type") || "one_way",
    cabin_class: params.get("cabin_class") || "economy",
    adults: Number(params.get("adults") || 1),
    children: Number(params.get("children") || 0),
    infants: Number(params.get("infants") || 0),
  }), [params]);

  useEffect(() => {
    api.get("/airlines").then(r => setAirlines(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const body = {
      ...searchBody,
      sort_by: sort,
      max_price: maxPrice < 100000 ? maxPrice : null,
      airlines: selectedAirlines,
      stops: stops,
      refundable: refundable,
      departure_time_bucket: timeBucket,
    };
    api.post("/flights/search", body)
      .then(r => setFlights(r.data.flights))
      .catch(() => setFlights([]))
      .finally(() => setLoading(false));
  }, [searchBody, sort, maxPrice, selectedAirlines, stops, refundable, timeBucket]);

  const toggleAirline = (code) => {
    setSelectedAirlines(prev => prev.includes(code) ? prev.filter(x => x !== code) : [...prev, code]);
  };

  const clearFilters = () => {
    setMaxPrice(100000);
    setSelectedAirlines([]);
    setStops(null);
    setRefundable(null);
    setTimeBucket(null);
  };

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />

      {/* Sticky search summary */}
      <div className="sticky top-16 z-30 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <FlightSearchWidget
            compact
            initial={{
              source: searchBody.source,
              destination: searchBody.destination,
              departure: searchBody.departure_date,
              tripType: searchBody.trip_type,
              cabin: searchBody.cabin_class,
              adults: searchBody.adults,
              children: searchBody.children,
              infants: searchBody.infants,
            }}
          />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Filters */}
        <aside className="lg:col-span-3">
          <div className="rounded-2xl border border-border bg-card p-5 sticky top-[16.5rem]" data-testid="filters-panel">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4" /> Filters
              </h3>
              <button onClick={clearFilters} className="text-xs text-primary hover:underline" data-testid="clear-filters">Clear</button>
            </div>

            {/* Price */}
            <div className="mb-6">
              <Label className="text-xs uppercase tracking-widest text-muted-foreground">Max Price</Label>
              <div className="mt-2 text-sm font-semibold">₹{maxPrice.toLocaleString("en-IN")}</div>
              <Slider
                min={2000}
                max={100000}
                step={500}
                value={[maxPrice]}
                onValueChange={(v) => setMaxPrice(v[0])}
                className="mt-2"
                data-testid="filter-price"
              />
            </div>

            {/* Stops */}
            <div className="mb-6">
              <Label className="text-xs uppercase tracking-widest text-muted-foreground mb-2 block">Stops</Label>
              <div className="flex flex-wrap gap-2">
                {[["any", null], ["Non-stop", 0], ["1 stop", 1], ["2+ stops", 2]].map(([label, val]) => (
                  <button
                    key={label}
                    data-testid={`stops-${label}`}
                    onClick={() => setStops(val)}
                    className={`px-3 py-1 rounded-full text-xs border ${stops === val ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-secondary"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Departure Time */}
            <div className="mb-6">
              <Label className="text-xs uppercase tracking-widest text-muted-foreground mb-2 block">Departure</Label>
              <div className="grid grid-cols-2 gap-2">
                {TIME_BUCKETS.map(t => (
                  <button
                    key={t.id}
                    onClick={() => setTimeBucket(timeBucket === t.id ? null : t.id)}
                    data-testid={`time-${t.id}`}
                    className={`px-3 py-1.5 rounded-full text-xs border ${timeBucket === t.id ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-secondary"}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Airlines */}
            <div className="mb-6">
              <Label className="text-xs uppercase tracking-widest text-muted-foreground mb-2 block">Airlines</Label>
              <div className="space-y-2 max-h-56 overflow-auto pr-2">
                {airlines.map(a => (
                  <label key={a.code} className="flex items-center gap-2 cursor-pointer" data-testid={`filter-airline-${a.code}`}>
                    <Checkbox checked={selectedAirlines.includes(a.code)} onCheckedChange={() => toggleAirline(a.code)} />
                    <span className="w-6 h-6 rounded text-white text-[10px] font-bold grid place-items-center" style={{ backgroundColor: a.color }}>{a.code}</span>
                    <span className="text-sm">{a.name}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Refundable */}
            <div>
              <Label className="text-xs uppercase tracking-widest text-muted-foreground mb-2 block">Ticket type</Label>
              <div className="flex gap-2">
                {[["Any", null], ["Refundable", true], ["Non-refund", false]].map(([label, val]) => (
                  <button
                    key={label}
                    onClick={() => setRefundable(val)}
                    data-testid={`refundable-${label}`}
                    className={`px-3 py-1 rounded-full text-xs border ${refundable === val ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-secondary"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Results */}
        <main className="lg:col-span-9">
          {/* Sort tabs */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <div className="text-sm text-muted-foreground mr-auto" data-testid="results-count">
              {loading ? "Searching..." : `${flights.length} flights found`} — {searchBody.source} → {searchBody.destination}
            </div>
            {SORT_TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setSort(t.id)}
                data-testid={`sort-${t.id}`}
                className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  sort === t.id ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-secondary"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-40 w-full rounded-2xl" />
              ))}
            </div>
          ) : flights.length === 0 ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-2xl border border-dashed border-border bg-card p-12 text-center" data-testid="no-flights">
              <div className="w-14 h-14 rounded-2xl bg-secondary grid place-items-center mx-auto mb-3">
                <Sparkles className="w-6 h-6 text-muted-foreground" />
              </div>
              <div className="font-display text-xl font-bold">No flights match your filters</div>
              <p className="text-sm text-muted-foreground mt-1">Try adjusting your filters or changing the date.</p>
              <Button className="mt-4 rounded-full" onClick={clearFilters}>Clear filters</Button>
            </motion.div>
          ) : (
            <div className="space-y-4">
              {flights.map((f, i) => <FlightCard key={f.id} flight={f} index={i} />)}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
