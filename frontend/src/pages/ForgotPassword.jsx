import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import api, { formatApiErrorDetail } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";

export default function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const navigate = useNavigate();

  const requestOtp = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      if (data.otp) setDevOtp(data.otp);
      toast.success("OTP sent (mock). Check screen for dev OTP.");
      setStep(2);
    } catch (err) {
      setError(formatApiErrorDetail(err.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  const verifyAndReset = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.post("/auth/verify-otp", { email, otp, new_password: newPassword });
      toast.success("Password reset successful. Please log in.");
      navigate("/login");
    } catch (err) {
      setError(formatApiErrorDetail(err.response?.data?.detail));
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
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl font-bold">
            {step === 1 ? "Forgot password?" : "Verify OTP"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {step === 1 ? "We'll send a 6-digit OTP to reset your password." : `OTP sent to ${email}`}
          </p>

          {step === 1 ? (
            <form onSubmit={requestOtp} className="mt-6 space-y-4" data-testid="forgot-form">
              <div>
                <Label>Email</Label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="forgot-email" className="h-11 rounded-xl mt-1" />
              </div>
              {error && <div className="text-sm text-destructive">{error}</div>}
              <Button type="submit" disabled={loading} data-testid="forgot-submit" className="w-full h-11 rounded-full bg-primary hover:bg-primary/90">
                {loading ? "Sending..." : "Send OTP"}
              </Button>
            </form>
          ) : (
            <form onSubmit={verifyAndReset} className="mt-6 space-y-4" data-testid="verify-form">
              {devOtp && (
                <div className="p-3 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs" data-testid="dev-otp">
                  DEV OTP: <span className="font-mono font-bold">{devOtp}</span>
                </div>
              )}
              <div>
                <Label>6-digit OTP</Label>
                <Input required maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} data-testid="verify-otp" className="h-11 rounded-xl mt-1 tracking-widest text-center font-mono" />
              </div>
              <div>
                <Label>New password</Label>
                <Input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} data-testid="verify-new-password" className="h-11 rounded-xl mt-1" />
              </div>
              {error && <div className="text-sm text-destructive">{error}</div>}
              <Button type="submit" disabled={loading} data-testid="verify-submit" className="w-full h-11 rounded-full bg-primary hover:bg-primary/90">
                {loading ? "Verifying..." : "Reset password"}
              </Button>
            </form>
          )}

          <div className="text-sm mt-4">
            Remember password? <Link to="/login" className="text-primary hover:underline">Sign in</Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
