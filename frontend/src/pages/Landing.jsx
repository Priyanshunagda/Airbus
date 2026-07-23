import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import FlightSearchWidget from "@/components/FlightSearchWidget";
import { Sparkles, Shield, Zap, Globe, TicketPercent } from "lucide-react";

const HERO_BG = "https://images.unsplash.com/photo-1499063078284-f78f7d89616a?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NTN8MHwxfHNlYXJjaHw0fHxhaXJwbGFuZSUyMGZseWluZyUyMGFib3ZlJTIwY2xvdWRzfGVufDB8fHx8MTc4NDc4ODc4N3ww&ixlib=rb-4.1.0&q=85";

const features = [
  { icon: Shield, title: "Secure Booking", desc: "Bank-grade encryption on every transaction" },
  { icon: Zap, title: "Instant Confirmation", desc: "PNR + ticket delivered in seconds" },
  { icon: Globe, title: "40+ Destinations", desc: "Domestic & international coverage" },
  { icon: TicketPercent, title: "Real Discounts", desc: "Coupons, wallet, bank offers stack up" },
];

const offers = [
  { code: "WELCOME500", title: "First Booking", desc: "Flat ₹500 off — new users only", tone: "from-emerald-500 to-teal-500" },
  { code: "FLASH999", title: "Flash Sale", desc: "Flat ₹999 off — limited time", tone: "from-rose-500 to-orange-500" },
  { code: "HDFCFEST", title: "HDFC Bank", desc: "12% off on HDFC credit cards", tone: "from-blue-500 to-indigo-500" },
  { code: "LOYAL25", title: "Loyalty Reward", desc: "25% off for Platinum members", tone: "from-amber-500 to-yellow-500" },
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      <Navbar />

      {/* Hero */}
      <section className="relative min-h-[70vh] flex items-end pb-32 overflow-hidden">
        <div
          className="absolute inset-0 -z-10 bg-cover bg-center"
          style={{ backgroundImage: `url(${HERO_BG})` }}
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-background/40 via-background/50 to-background dark:from-black/60 dark:via-black/70 dark:to-background" />

        <div className="max-w-7xl mx-auto px-6 w-full pt-24">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass text-xs font-medium mb-6" data-testid="hero-badge">
              <Sparkles className="w-3.5 h-3.5 text-accent" /> Enterprise-grade airline reservations
            </div>
            <h1 className="font-display font-black text-4xl sm:text-5xl lg:text-6xl leading-[0.95] tracking-tight max-w-3xl">
              Book the sky.<br />
              <span className="text-primary">Effortlessly.</span> <span className="text-accent">Beautifully.</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-xl mt-5">
              Search 500+ flights across 15 airlines with real-time pricing, layered discounts, and a booking flow built for humans.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Search widget floating over hero */}
      <div className="max-w-7xl mx-auto px-6 -mt-24 relative z-10">
        <FlightSearchWidget />
      </div>

      {/* Features */}
      <section className="max-w-7xl mx-auto px-6 mt-24 grid grid-cols-2 md:grid-cols-4 gap-4" data-testid="features-grid">
        {features.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.05 }}
            className="p-5 rounded-2xl border border-border bg-card hover:shadow-lg hover:-translate-y-1 transition-transform"
          >
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center mb-3">
              <f.icon className="w-5 h-5" />
            </div>
            <h3 className="font-semibold">{f.title}</h3>
            <p className="text-sm text-muted-foreground mt-1">{f.desc}</p>
          </motion.div>
        ))}
      </section>

      {/* Offers */}
      <section className="max-w-7xl mx-auto px-6 mt-24">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="font-display font-bold text-3xl">Live offers</h2>
            <p className="text-muted-foreground mt-1">Stack discounts with coupons, wallet & bank offers.</p>
          </div>
          <Link to="/coupons" className="text-sm text-primary hover:underline" data-testid="link-view-all-offers">View all →</Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {offers.map((o, i) => (
            <motion.div
              key={o.code}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
              className={`relative rounded-2xl p-6 text-white bg-gradient-to-br ${o.tone} shadow-lg overflow-hidden`}
              data-testid={`offer-card-${o.code}`}
            >
              <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/20 blur-xl" />
              <div className="text-xs uppercase tracking-widest opacity-80">{o.title}</div>
              <div className="font-display text-2xl font-bold mt-2">{o.code}</div>
              <p className="text-sm opacity-90 mt-1">{o.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <footer className="mt-32 border-t border-border">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div>© {new Date().getFullYear()} SkyBook Pro. Enterprise Airline Reservations.</div>
          <div className="flex gap-6">
            <Link to="/login" className="hover:text-foreground">Login</Link>
            <Link to="/register" className="hover:text-foreground">Register</Link>
            <a href="#" className="hover:text-foreground">Support</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
