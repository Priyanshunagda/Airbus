import { useState, useEffect, useId } from "react";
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
import { addDays, format, isValid, parseISO, startOfDay } from "date-fns";

const trips = [
  { id: "one_way", label: "One Way" },
  { id: "round_trip", label: "Round Trip" },
];

function airportOptions(airports, query) {
  const search = query.trim().toLowerCase();
  return airports.filter(({ code, city, name, reference }) =>
    [code, city, name, reference?.icao_code].some((value) => value?.toLowerCase().includes(search))
  ).slice(0, 8);
}

function initialDate(value, fallback) {
  const parsed = value && parseISO(value);
  return isValid(parsed) ? parsed : fallback;
}

export default function FlightSearchWidget({ compact = false, initial }) {
  const navigate = useNavigate();
  const fieldId = useId();
  const [tripType, setTripType] = useState(initial?.tripType === "round_trip" ? "round_trip" : "one_way");
  const [source, setSource] = useState(initial?.source || "");
  const [destination, setDestination] = useState(initial?.destination || "");
  const [departure, setDeparture] = useState(() => initialDate(initial?.departure, addDays(startOfDay(new Date()), 1)));
  const [returnDate, setReturnDate] = useState(() => initialDate(initial?.returnDate, null));
  const [cabin, setCabin] = useState(initial?.cabin || "economy");
  const [adults, setAdults] = useState(initial?.adults || 1);
  const [children, setChildren] = useState(initial?.children || 0);
  const [infants, setInfants] = useState(initial?.infants || 0);

  const [airports, setAirports] = useState([]);
  const [searchError, setSearchError] = useState("");
  const [srcOpen, setSrcOpen] = useState(false);
  const [dstOpen, setDstOpen] = useState(false);
  const srcOptions = airportOptions(airports, source);
  const dstOptions = airportOptions(airports, destination);

  useEffect(() => {
    api.get("/airports?limit=200").then((r) => setAirports(r.data)).catch(() => {});
  }, []);

  const onSwap = () => {
    setSource(destination);
    setDestination(source);
  };

  const onSearch = () => {
    const from = source.trim().toUpperCase();
    const to = destination.trim().toUpperCase();
    if (![from, to].every((code) => /^[A-Z]{3}$/.test(code) && (!airports.length || airports.some((airport) => airport.code === code)))) {
      setSearchError("Choose a departure and destination airport.");
      return;
    }
    if (from === to) {
      setSearchError("Choose two different airports.");
      return;
    }
    if (tripType === "round_trip" && (!returnDate || returnDate < departure)) {
      setSearchError("Choose a return date on or after departure.");
      return;
    }
    setSearchError("");
    const params = new URLSearchParams({
      source: from,
      destination: to,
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
      className={`rounded-2xl border bg-card p-4 sm:p-6 ${compact ? "" : "shadow-[0_14px_45px_-20px_rgba(12,36,67,0.45)]"}`}
      data-testid="flight-search-widget"
    >
      {/* Trip type tabs */}
      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-xl bg-secondary p-1" role="group" aria-label="Trip type">
        {trips.map((t) => (
          <button
            key={t.id}
            data-testid={`trip-tab-${t.id}`}
            aria-pressed={tripType === t.id}
            onClick={() => setTripType(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              tripType === t.id
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {/* Source */}
        <div className="relative">
          <Label htmlFor={`${fieldId}-from`} className="text-xs font-semibold text-muted-foreground">From</Label>
          <div className="relative">
            <Plane className="absolute left-3 top-3 w-4 h-4 text-muted-foreground -rotate-45" />
            <Input
              id={`${fieldId}-from`}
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
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setSource(a.code); setSrcOpen(false); }}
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
        <div className="hidden lg:flex items-end pb-1 justify-center">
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
        <div className="relative">
          <Label htmlFor={`${fieldId}-to`} className="text-xs font-semibold text-muted-foreground">To</Label>
          <div className="relative">
            <Plane className="absolute left-3 top-3 w-4 h-4 text-muted-foreground rotate-45" />
            <Input
              id={`${fieldId}-to`}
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
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setDestination(a.code); setDstOpen(false); }}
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
        <div>
          <Label htmlFor={`${fieldId}-departure`} className="text-xs font-semibold text-muted-foreground">Departure</Label>
          <Popover>
            <PopoverTrigger asChild>
              <button
                id={`${fieldId}-departure`}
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
        <div>
          <Label htmlFor={`${fieldId}-return`} className="text-xs font-semibold text-muted-foreground">Return</Label>
          <Popover>
            <PopoverTrigger asChild>
              <button
                id={`${fieldId}-return`}
                data-testid="date-return"
                disabled={tripType !== "round_trip"}
                className="w-full h-12 rounded-xl border border-input bg-background px-3 flex items-center gap-2 text-sm hover:bg-secondary/50 transition-colors disabled:opacity-50"
              >
                <CalendarIcon className="w-4 h-4 text-muted-foreground" />
                {returnDate ? format(returnDate, "dd MMM yyyy") : "Add return"}
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="bg-popover p-0">
              <Calendar mode="single" selected={returnDate} onSelect={setReturnDate} disabled={{ before: departure }} initialFocus />
            </PopoverContent>
          </Popover>
        </div>

        {/* Passenger + Class */}
        <div>
          <Label htmlFor={`${fieldId}-class`} className="text-xs font-semibold text-muted-foreground">Cabin class</Label>
          <Select value={cabin} onValueChange={setCabin}>
            <SelectTrigger id={`${fieldId}-class`} data-testid="cabin-class" className="h-12 rounded-xl">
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
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Users className="w-4 h-4 text-muted-foreground" />
          {[
            ["Adults", adults, setAdults, 1, 9],
            ["Children", children, setChildren, 0, 6],
            ["Infants", infants, setInfants, 0, 4],
          ].map(([label, v, set, min, max]) => (
            <div key={label} className="flex items-center gap-2 bg-secondary rounded-full px-3 py-1.5" data-testid={`passenger-${label.toLowerCase()}`}>
              <span className="text-xs text-muted-foreground">{label}</span>
              <button aria-label={`Remove ${label.toLowerCase()}`} disabled={v <= min} className="w-6 h-6 rounded-full bg-background border border-border grid place-items-center text-xs disabled:opacity-50" onClick={() => set(v - 1)} data-testid={`pax-${label.toLowerCase()}-dec`}>−</button>
              <span className="w-4 text-center font-semibold">{v}</span>
              <button aria-label={`Add ${label.toLowerCase()}`} disabled={v >= max} className="w-6 h-6 rounded-full bg-background border border-border grid place-items-center text-xs disabled:opacity-50" onClick={() => set(v + 1)} data-testid={`pax-${label.toLowerCase()}-inc`}>+</button>
            </div>
          ))}
        </div>

        <Button
          data-testid="search-flights-btn"
          onClick={onSearch}
          className="w-full sm:ml-auto sm:w-auto h-12 rounded-xl px-7 font-semibold"
        >
          <Search className="w-4 h-4 mr-2" /> Search Flights
        </Button>
      </div>
      {searchError && <p role="alert" className="mt-3 text-sm text-destructive">{searchError}</p>}
    </motion.div>
  );
}
