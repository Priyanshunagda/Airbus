import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { motion } from "framer-motion";
import { Wallet, Ticket, Heart, Bell } from "lucide-react";

export default function CustomerDashboard() {
  const { user } = useAuth();

  const stats = [
    { label: "Wallet Balance", value: `₹${(user?.wallet_balance || 0).toLocaleString("en-IN")}`, icon: Wallet, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    { label: "Total Bookings", value: "0", icon: Ticket, tone: "bg-primary/10 text-primary" },
    { label: "Favorite Routes", value: "0", icon: Heart, tone: "bg-rose-500/10 text-rose-500" },
    { label: "Notifications", value: "3", icon: Bell, tone: "bg-amber-500/10 text-amber-500" },
  ];

  return (
    <div className="min-h-screen bg-secondary/30">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="font-display text-3xl md:text-4xl font-bold" data-testid="customer-dashboard-title">
            Welcome, {user?.name?.split(" ")[0] || "traveler"}
          </h1>
          <p className="text-muted-foreground mt-1">Manage your trips, wallet and preferences in one place.</p>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="rounded-2xl border border-border bg-card p-5"
              data-testid={`kpi-${s.label.toLowerCase().replace(/\s+/g, "-")}`}
            >
              <div className={`w-10 h-10 rounded-xl ${s.tone} grid place-items-center mb-3`}>
                <s.icon className="w-5 h-5" />
              </div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">{s.label}</div>
              <div className="text-2xl font-display font-bold mt-1">{s.value}</div>
            </motion.div>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display text-xl font-bold">Recent bookings</h3>
            <p className="text-sm text-muted-foreground mt-1">Your booking history will appear here.</p>
            <div className="mt-6 p-8 rounded-xl border border-dashed border-border text-center text-sm text-muted-foreground">
              You don't have any bookings yet. Search for flights to get started.
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display text-xl font-bold">Profile</h3>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Name</span><span className="font-medium">{user?.name}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Email</span><span className="font-medium truncate ml-2">{user?.email}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Role</span><span className="font-medium capitalize">{user?.role?.replace("_", " ")}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Member since</span><span className="font-medium">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
