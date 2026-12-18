import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import api, { formatApiErrorDetail } from "@/lib/api";
import { toast } from "sonner";

export default function EmployeeActivation() {
  const location = useLocation();
  const navigate = useNavigate();
  const token = location.hash.slice(1);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function activate(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api.post("/auth/activate-employee", { token, password });
      toast.success("Employee account activated", { description: "Sign in with your work email and new password." });
      navigate("/login", { replace: true });
    } catch (requestError) {
      setError(formatApiErrorDetail(requestError.response?.data?.detail));
    } finally { setBusy(false); }
  }

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-md px-5 py-12">
        <section className="rounded-2xl border bg-card p-6">
          <h1 className="font-display text-3xl font-bold">Activate employee account</h1>
          {token ? (
            <form onSubmit={activate} className="mt-5 space-y-4">
              <div><Label htmlFor="employee-password">New password</Label>
                <Input id="employee-password" type="password" autoComplete="new-password" minLength={12} maxLength={72}
                  required value={password} onChange={(event) => setPassword(event.target.value)} />
                <p className="mt-1 text-xs text-muted-foreground">Use at least 12 characters.</p></div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={busy}>{busy ? "Activating…" : "Activate account"}</Button>
            </form>
          ) : <p className="mt-3 text-sm text-muted-foreground">Open the invitation link shared by your SkyBook administrator.</p>}
          <Link className="mt-4 inline-block text-sm font-medium text-primary underline" to="/login">Go to sign in</Link>
        </section>
      </main>
    </>
  );
}
