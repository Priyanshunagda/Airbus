import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import { Plane } from "lucide-react";

export default function Login() {
  const { login, formatApiErrorDetail } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const u = await login(email, password);
      toast.success(`Welcome back, ${u.name.split(" ")[0]}!`);
      const to = u.role === "admin" ? "/admin" : (location.state?.from || "/");
      navigate(to);
    } catch (err) {
      setError(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-md mx-auto px-6 py-16">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card rounded-3xl p-8">
          <div className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground grid place-items-center mb-4">
            <Plane className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl font-bold">Welcome back</h1>
          <p className="text-sm text-muted-foreground mt-1">Log in to book flights, view history and manage bookings.</p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4" data-testid="login-form">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="login-email" className="h-11 rounded-xl mt-1" />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} data-testid="login-password" className="h-11 rounded-xl mt-1" />
            </div>
            {error && <div className="text-sm text-destructive" data-testid="login-error">{error}</div>}
            <Button type="submit" disabled={loading} data-testid="login-submit" className="w-full h-11 rounded-full bg-primary hover:bg-primary/90">
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <div className="flex items-center justify-between mt-4 text-sm">
            <Link to="/forgot-password" className="text-primary hover:underline" data-testid="link-forgot">Forgot password?</Link>
            <Link to="/register" className="text-primary hover:underline" data-testid="link-register">Create account</Link>
          </div>

          <div className="mt-6 p-3 rounded-xl bg-secondary text-xs text-muted-foreground">
            <div className="font-semibold text-foreground mb-1">Demo credentials</div>
            Admin: admin@skybookpro.com / Admin@123<br />
            Customer: customer@skybookpro.com / Customer@123
          </div>
        </motion.div>
      </div>
    </div>
  );
}
