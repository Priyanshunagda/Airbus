import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DialogFooter } from "@/components/ui/dialog";
import { CABINS } from "@/lib/flightCabins";

const selectClass = "h-10 w-full rounded-lg border bg-background px-2 text-sm";

export default function NewFlightForm({ airports, airlines, assignedAirline, onSave, saving }) {
  const [form, setForm] = useState({
    flight_number: "", airline_code: assignedAirline || "", source_code: "", destination_code: "",
    departure_time: "", arrival_time: "", base_fare: "", tax: "0", convenience_fee: "150",
    aircraft: "", cabin_class: "economy", total_seats: "180", stops: "0",
    available_seats: "180", layover_city: "", refundable: true, meals_included: false, active: true,
  });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  function submit(event) {
    event.preventDefault();
    const departure = new Date(form.departure_time);
    const arrival = new Date(form.arrival_time);
    const values = Object.fromEntries(["base_fare", "tax", "convenience_fee", "total_seats", "available_seats", "stops"].map((key) => [key, Number(form[key])]));
    onSave({
      ...form, ...values, departure_time: departure.toISOString(), arrival_time: arrival.toISOString(),
      duration_minutes: Math.floor((arrival - departure) / 60000), layover_city: form.layover_city.trim() || null,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="new-flight-airline">Airline</Label>
          <select id="new-flight-airline" className={selectClass} required disabled={Boolean(assignedAirline)}
            value={form.airline_code} onChange={(event) => update("airline_code", event.target.value)}>
            <option value="">Select an airline</option>
            {airlines.map((airline) => <option key={airline.code} value={airline.code} label={`${airline.name} (${airline.code})`} />)}
          </select>
        </div>
        <div>
          <Label htmlFor="new-flight-cabin">Cabin</Label>
          <select id="new-flight-cabin" className={selectClass} value={form.cabin_class} onChange={(event) => update("cabin_class", event.target.value)}>
            {Object.entries(CABINS).map(([code, name]) => <option key={code} value={code} label={name} />)}
          </select>
        </div>
        {[["source_code", "Departure airport"], ["destination_code", "Destination airport"]].map(([key, label]) => (
          <div key={key}>
            <Label htmlFor={`new-flight-${key}`}>{label}</Label>
            <select id={`new-flight-${key}`} className={selectClass} required value={form[key]} onChange={(event) => update(key, event.target.value)}>
              <option value="">Choose an airport</option>
              {airports.map((airport) => <option key={airport.code} value={airport.code} label={`${airport.city} (${airport.code})`} />)}
            </select>
          </div>
        ))}
        {[
          ["flight_number", "Flight number", "text"], ["aircraft", "Aircraft", "text"],
          ["departure_time", "Departure · local time", "datetime-local"], ["arrival_time", "Arrival · local time", "datetime-local"],
          ["base_fare", "Base fare (₹)", "number"], ["tax", "Taxes (₹)", "number"], ["convenience_fee", "Booking fee (₹)", "number"],
          ["stops", "Stops", "number"], ["total_seats", "Seat capacity", "number"], ["available_seats", "Seats available", "number"],
        ].map(([key, label, type]) => (
          <div key={key}>
            <Label htmlFor={`new-flight-${key}`}>{label}</Label>
            <Input id={`new-flight-${key}`} required type={type} value={form[key]}
              min={type === "number" ? (key === "total_seats" ? 1 : 0) : undefined}
              max={key === "stops" ? 2 : key.endsWith("seats") ? 900 : undefined}
              step={["base_fare", "tax", "convenience_fee"].includes(key) ? "0.01" : undefined}
              onChange={(event) => update(key, event.target.value)} />
          </div>
        ))}
        {Number(form.stops) > 0 && <div className="sm:col-span-2">
          <Label htmlFor="new-flight-layover">Layover city</Label>
          <Input id="new-flight-layover" required value={form.layover_city} onChange={(event) => update("layover_city", event.target.value)} />
        </div>}
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {[["active", "Publish immediately"], ["refundable", "Refundable"], ["meals_included", "Meals included"]].map(([key, label]) => (
          <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={form[key]} onChange={(event) => update(key, event.target.checked)} />{label}</label>
        ))}
      </div>
      <DialogFooter><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Create flight"}</Button></DialogFooter>
    </form>
  );
}
