import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import api from "@/lib/api";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Copy, TicketPercent } from "lucide-react";

const CATEGORY_TONES = {
  first_booking: "from-emerald-500 to-teal-500",
  student: "from-sky-500 to-blue-500",
  military: "from-slate-700 to-slate-900",
  senior: "from-amber-500 to-orange-500",
  weekend: "from-purple-500 to-fuchsia-500",
  flash: "from-rose-500 to-orange-500",
  bank: "from-blue-600 to-indigo-600",
  loyalty: "from-amber-500 to-yellow-500",
  festival: "from-pink-500 to-rose-500",
  promo: "from-primary to-accent",
};

export default function Coupons() {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/coupons")
      .then((r) => setCoupons(r.data))
      .finally(() => setLoading(false));
  }, []);

  const copy = (code) => {
    navigator.clipboard.writeText(code);
    toast.success(`Copied ${code}`);
  };

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-10">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Discount Engine</div>
        <h1 className="font-display text-3xl md:text-4xl font-bold" data-testid="coupons-title">Live offers & coupons</h1>
        <p className="text-muted-foreground mt-1">Stack coupons with wallet credit and bank offers at checkout.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-8" data-testid="coupons-grid">
          {loading ? (
            [...Array(6)].map((_, i) => <div key={i} className="h-40 rounded-2xl bg-card animate-pulse" />)
          ) : coupons.map((c, i) => (
            <motion.div
              key={c.code}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className={`relative rounded-2xl p-6 text-white bg-gradient-to-br ${CATEGORY_TONES[c.category] || "from-primary to-accent"} shadow-lg overflow-hidden`}
              data-testid={`coupon-${c.code}`}
            >
              <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-white/20 blur-xl" />
              <div className="flex items-center gap-2 text-xs uppercase tracking-widest opacity-90">
                <TicketPercent className="w-3.5 h-3.5" /> {c.category.replace("_", " ")}
              </div>
              <h3 className="font-display text-2xl font-bold mt-3">{c.title}</h3>
              <p className="text-sm opacity-90 mt-1">{c.description}</p>
              <div className="mt-6 flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-widest opacity-80">Code</div>
                  <div className="font-mono font-bold text-lg">{c.code}</div>
                </div>
                <button
                  onClick={() => copy(c.code)}
                  data-testid={`copy-${c.code}`}
                  className="px-3 py-1.5 rounded-full bg-white/25 hover:bg-white/40 text-xs font-semibold flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
              </div>
              <div className="text-[11px] mt-2 opacity-80">
                Min fare ₹{c.min_fare} · Up to ₹{c.max_discount} off
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
