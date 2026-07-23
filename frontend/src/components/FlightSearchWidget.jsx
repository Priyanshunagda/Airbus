import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from "@/components/ui/select";
import { Plane, ArrowLeftRight, CalendarIcon, Users, Search } from "lucide-react";
import { format } from "date-fns";

const trips = [
  { id: "one_way", label: "One Way" },
  { id: "round_trip", label: "Round Trip" },
  { id: "multi_city", label: "Multi City" },
];

export default function FlightSearchWidget({ compact = false, initial }) {
  const navigate = useNavigate();
  const [tripType, setTripType] = useState(initial?.tripType || "one_way");
  const [source, setSource] = useState(initial?.source || "");
  const [destination, setDestination] = useState(initial?.destination || "");
  const [departure, setDeparture] = useState(initial?.departure ? new Date(initial.departure) : new Date(Date.now() + 24 * 3600 * 1000));
  const [returnDate, setReturnDate] = useState(initial?.returnDate ? new Date(initial.returnDate) : null);
  const [cabin, setCabin] = useState(initial?.cabin || "economy");
  const [adults, setAdults] = useState(initial?.adults || 1);
  const [children, setChildren] = useState(initial?.children || 0);
  const [infants, setInfants] = useState(initial?.infants || 0);

  const [airports, setAirports] = useState([]);
  const [srcOptions, setSrcOptions] = useState([]);
  const [dstOptions, setDstOptions] = useState([]);
  const [srcOpen, setSrcOpen] = useState(false);
  const [dstOpen, setDstOpen] = useState(false);
  const srcRef = useRef(null);
  const dstRef = useRef(null);

  useEffect(() => {
    api.get("/airports?limit=40").then((r) => setAirports(r.data)).catch(() => {});
  }, []);

  const filterAirports = (q) => {
    if (!q) return airports.slice(0, 8);
    const s = q.toLowerCase();
    return airports.filter(a =>
      a.code.toLowerCase().startsWith(s) ||
      a.city.toLowerCase().includes(s) ||
      a.name.toLowerCase().includes(s)
    ).slice(0, 8);
  };

  useEffect(() => setSrcOptions(filterAirports(source)), [source, airports]);
  useEffect(() => setDstOptions(filterAirports(destination)), [destination, airports]);

  const onSwap = () => {
    setSource(destination);
    setDestination(source);
  };

  const onSearch = () => {
    if (!source || !destination) return;
    const params = new URLSearchParams({
      source: source.toUpperCase().slice(0, 3),
      destination: destination.toUpperCase().slice(0, 3),
      departure_date: format(departure, "yyyy-MM-dd"),
      trip_type: tripType,
      cabin_class: cabin,
      adults: String(adults),
      children: String(children),
      infants: String(infants),
    });
    if (returnDate && tripType === "round_trip") {
      params.set("return_date", format(returnDate, "yyyy-MM-dd"));
    }
    const path = tripType === "round_trip" && returnDate ? "/flights/round-trip" : "/flights";
    navigate(`${path}?${params.toString()}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className={`glass-card rounded-3xl p-6 md:p-8 ${compact ? "" : "shadow-2xl"}`}
      data-testid="flight-search-widget"
    >
      {/* Trip type tabs */}
      <div className="flex flex-wrap gap-2 mb-6" role="tablist">
        {trips.map((t) => (
          <button
            key={t.id}
            data-testid={`trip-tab-${t.id}`}
            onClick={() => setTripType(t.id)}
            className={`px-5 py-2 rounded-full text-sm font-medium transition-colors ${
              tripType === t.id
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Source */}
        <div className="md:col-span-3 relative" ref={srcRef}>
          <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">From</Label>
          <div className="relative">
            <Plane className="absolute left-3 top-3 w-4 h-4 text-muted-foreground -rotate-45" />
            <Input
              data-testid="search-source"
              placeholder="Delhi (DEL)"
              value={source}
              onChange={(e) => { setSource(e.target.value); setSrcOpen(true); }}
              onFocus={() => setSrcOpen(true)}
              onBlur={() => setTimeout(() => setSrcOpen(false), 150)}
              className="pl-9 h-12 rounded-xl"
            />
            {srcOpen && srcOptions.length > 0 && (
              <div className="absolute z-30 top-full left-0 right-0 mt-1 bg-popover border border-border rounded-xl shadow-xl max-h-64 overflow-auto">
                {srcOptions.map(a => (
                  <button
                    key={a.code}
                    data-testid={`src-option-${a.code}`}
                    onMouseDown={(e) => { e.preventDefault(); setSource(a.code); setSrcOpen(false); }}
                    className="w-full text-left px-4 py-2 hover:bg-secondary flex justify-between items-center"
                  >
                    <div>
                      <div className="font-medium">{a.city} <span className="text-muted-foreground text-xs">({a.code})</span></div>
                      <div className="text-xs text-muted-foreground truncate">{a.name}</div>
                    </div>
                    <span className="text-xs text-muted-foreground">{a.country}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Swap button */}
        <div className="hidden md:flex md:col-span-1 items-end pb-1 justify-center">
          <button
            data-testid="swap-airports"
            onClick={onSwap}
            aria-label="Swap"
            className="w-10 h-10 rounded-full border border-border bg-background hover:bg-secondary grid place-items-center transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        {/* Destination */}
        <div className="md:col-span-3 relative" ref={dstRef}>
          <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">To</Label>
          <div className="relative">
            <Plane className="absolute left-3 top-3 w-4 h-4 text-muted-foreground rotate-45" />
            <Input
              data-testid="search-destination"
              placeholder="Mumbai (BOM)"
              value={destination}
              onChange={(e) => { setDestination(e.target.value); setDstOpen(true); }}
              onFocus={() => setDstOpen(true)}
              onBlur={() => setTimeout(() => setDstOpen(false), 150)}
              className="pl-9 h-12 rounded-xl"
            />
            {dstOpen && dstOptions.length > 0 && (
              <div className="absolute z-30 top-full left-0 right-0 mt-1 bg-popover border border-border rounded-xl shadow-xl max-h-64 overflow-auto">
                {dstOptions.map(a => (
                  <button
                    key={a.code}
                    data-testid={`dst-option-${a.code}`}
                    onMouseDown={(e) => { e.preventDefault(); setDestination(a.code); setDstOpen(false); }}
                    className="w-full text-left px-4 py-2 hover:bg-secondary flex justify-between items-center"
                  >
                    <div>
                      <div className="font-medium">{a.city} <span className="text-muted-foreground text-xs">({a.code})</span></div>
                      <div className="text-xs text-muted-foreground truncate">{a.name}</div>
                    </div>
                    <span className="text-xs text-muted-foreground">{a.country}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Departure */}
        <div className="md:col-span-2">
          <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">Departure</Label>
          <Popover>
            <PopoverTrigger asChild>
              <button
                data-testid="date-departure"
                className="w-full h-12 rounded-xl border border-input bg-background px-3 flex items-center gap-2 text-sm hover:bg-secondary/50 transition-colors"
              >
                <CalendarIcon className="w-4 h-4 text-muted-foreground" />
                {format(departure, "dd MMM yyyy")}
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="bg-popover p-0">
              <Calendar mode="single" selected={departure} onSelect={(d) => d && setDeparture(d)} initialFocus />
            </PopoverContent>
          </Popover>
        </div>

        {/* Return */}
        <div className="md:col-span-2">
          <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">Return</Label>
          <Popover>
            <PopoverTrigger asChild>
              <button
                data-testid="date-return"
                disabled={tripType !== "round_trip"}
                className="w-full h-12 rounded-xl border border-input bg-background px-3 flex items-center gap-2 text-sm hover:bg-secondary/50 transition-colors disabled:opacity-50"
              >
                <CalendarIcon className="w-4 h-4 text-muted-foreground" />
                {returnDate ? format(returnDate, "dd MMM yyyy") : "Add return"}
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="bg-popover p-0">
              <Calendar mode="single" selected={returnDate} onSelect={setReturnDate} initialFocus />
            </PopoverContent>
          </Popover>
        </div>

        {/* Passenger + Class */}
        <div className="md:col-span-1">
          <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">Class</Label>
          <Select value={cabin} onValueChange={setCabin}>
            <SelectTrigger data-testid="cabin-class" className="h-12 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-popover">
              <SelectItem value="economy">Economy</SelectItem>
              <SelectItem value="premium_economy">Premium Economy</SelectItem>
              <SelectItem value="business">Business</SelectItem>
              <SelectItem value="first">First Class</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Passengers */}
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 text-sm">
          <Users className="w-4 h-4 text-muted-foreground" />
          {[
            ["Adults", adults, setAdults, 1, 9],
            ["Children", children, setChildren, 0, 6],
            ["Infants", infants, setInfants, 0, 4],
          ].map(([label, v, set, min, max]) => (
            <div key={label} className="flex items-center gap-2 bg-secondary rounded-full px-3 py-1.5" data-testid={`passenger-${label.toLowerCase()}`}>
              <span className="text-xs text-muted-foreground">{label}</span>
              <button className="w-5 h-5 rounded-full bg-background border border-border grid place-items-center text-xs" onClick={() => set(Math.max(min, v - 1))} data-testid={`pax-${label.toLowerCase()}-dec`}>−</button>
              <span className="w-4 text-center font-semibold">{v}</span>
              <button className="w-5 h-5 rounded-full bg-background border border-border grid place-items-center text-xs" onClick={() => set(Math.min(max, v + 1))} data-testid={`pax-${label.toLowerCase()}-inc`}>+</button>
            </div>
          ))}
        </div>

        <Button
          data-testid="search-flights-btn"
          onClick={onSearch}
          className="ml-auto h-12 rounded-full px-8 bg-accent hover:bg-accent/90 text-accent-foreground font-semibold shadow-lg shadow-accent/25 hover:-translate-y-0.5 transition-transform"
        >
          <Search className="w-4 h-4 mr-2" /> Search Flights
        </Button>
      </div>
    </motion.div>
  );
}
