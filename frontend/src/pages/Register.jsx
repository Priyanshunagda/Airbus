import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import { Plane } from "lucide-react";

const ROLES = [
  { value: "customer", label: "Customer" },
  { value: "airline_manager", label: "Airline Manager" },
  { value: "support", label: "Support Executive" },
];

export default function Register() {
  const { register, formatApiErrorDetail } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "customer" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(form);
      toast.success("Account created — welcome to SkyBook Pro!");
      navigate("/");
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
          <div className="w-12 h-12 rounded-2xl bg-accent text-accent-foreground grid place-items-center mb-4">
            <Plane className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl font-bold">Create your account</h1>
          <p className="text-sm text-muted-foreground mt-1">Get ₹500 welcome wallet credit on sign-up.</p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4" data-testid="register-form">
            <div>
              <Label>Full name</Label>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="register-name" className="h-11 rounded-xl mt-1" />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="register-email" className="h-11 rounded-xl mt-1" />
            </div>
            <div>
              <Label>Password</Label>
              <Input type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="register-password" className="h-11 rounded-xl mt-1" />
              <p className="text-xs text-muted-foreground mt-1">At least 6 characters.</p>
            </div>
            <div>
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                <SelectTrigger className="h-11 rounded-xl mt-1" data-testid="register-role"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-popover">
                  {ROLES.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {error && <div className="text-sm text-destructive" data-testid="register-error">{error}</div>}
            <Button type="submit" disabled={loading} data-testid="register-submit" className="w-full h-11 rounded-full bg-primary hover:bg-primary/90">
              {loading ? "Creating..." : "Create account"}
            </Button>
          </form>

          <div className="text-sm mt-4">
            Already have an account? <Link to="/login" className="text-primary hover:underline" data-testid="link-login">Sign in</Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
