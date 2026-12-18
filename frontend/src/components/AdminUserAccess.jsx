import { useEffect, useState } from "react";
import api, { formatApiErrorDetail } from "@/lib/api";
import { ROLE_LABELS } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

const PAGE_SIZE = 25;
const selectClass = "h-10 w-full rounded-lg border bg-background px-3 text-sm";

export default function UserAccessPanel() {
  const [accounts, setAccounts] = useState([]);
  const [airlines, setAirlines] = useState([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [inviting, setInviting] = useState(false);
  const [inviteLink, setInviteLink] = useState("");
  const [employee, setEmployee] = useState({ name: "", email: "", role: "support", airline_code: "", department: "", job_title: "" });

  useEffect(() => {
    api.get("/airlines").then(({ data }) => setAirlines(data)).catch(() => setAirlines([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setPending(true);
    setError("");
    const debounce = window.setTimeout(() => {
      api.get("/admin/users", { signal: controller.signal, params: {
        q: query, group: group || undefined, active: status || undefined,
        offset: page * PAGE_SIZE, limit: PAGE_SIZE + 1,
      } }).then(({ data }) => setAccounts(data))
        .catch((requestError) => {
          if (!controller.signal.aborted) setError(formatApiErrorDetail(requestError.response?.data?.detail));
        })
        .finally(() => { if (!controller.signal.aborted) setPending(false); });
    }, 180);
    return () => { window.clearTimeout(debounce); controller.abort(); };
  }, [query, group, status, page, revision]);

  async function saveAccount(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.patch(`/admin/users/${editing.id}/role`, {
        role: editing.role, name: editing.name, department: editing.department,
        job_title: editing.job_title, active: editing.active,
        airline_code: editing.role === "airline_manager" ? editing.airline_code : null,
      });
      setEditing(null);
      setRevision((current) => current + 1);
      toast.success("Account updated", {
        description: `${data.name} · ${data.active ? ROLE_LABELS[data.role] : "Suspended"}`,
      });
    } catch (requestError) {
      toast.error("Couldn’t update the account", { description: formatApiErrorDetail(requestError.response?.data?.detail) });
    } finally {
      setSaving(false);
    }
  }

  async function inviteEmployee(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post("/admin/employees", {
        ...employee, airline_code: employee.role === "airline_manager" ? employee.airline_code : null,
      });
      setInviteLink(`${window.location.origin}/employee/activate#${encodeURIComponent(data.token)}`);
      setRevision((current) => current + 1);
    } catch (requestError) {
      toast.error("Couldn’t invite employee", { description: formatApiErrorDetail(requestError.response?.data?.detail) });
    } finally { setSaving(false); }
  }

  async function reissueInvite() {
    setSaving(true);
    try {
      const { data } = await api.post(`/admin/employees/${editing.id}/invite`);
      setEditing(null);
      setInviteLink(`${window.location.origin}/employee/activate#${encodeURIComponent(data.token)}`);
      setInviting(true);
    } catch (requestError) {
      toast.error("Couldn’t renew invitation", { description: formatApiErrorDetail(requestError.response?.data?.detail) });
    } finally { setSaving(false); }
  }

  return (
    <section className="mt-4 rounded-2xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-xl font-semibold">People and access</h2>
          <p className="mt-1 text-sm text-muted-foreground">Find accounts, assign staff access, and manage account status.</p></div>
        <Button onClick={() => {
          setInviteLink("");
          setEmployee({ name: "", email: "", role: "support", airline_code: "", department: "", job_title: "" });
          setInviting(true);
        }}>Invite employee</Button>
      </div>
      <div className="my-5 grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Label htmlFor="account-search">Find an account</Label>
          <Input id="account-search" type="search" placeholder="Name, email, or department" className="mt-1 h-10"
            value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
        </div>
        <div>
          <Label htmlFor="account-group">Account type</Label>
          <select id="account-group" className={`mt-1 ${selectClass}`} value={group}
            onChange={(event) => { setGroup(event.target.value); setPage(0); }}>
            <option value="">All accounts</option><option value="staff">Employees</option><option value="customers">Customers</option>
          </select>
        </div>
        <div>
          <Label htmlFor="account-filter">Status</Label>
          <select id="account-filter" className={`mt-1 ${selectClass}`} value={status}
            onChange={(event) => { setStatus(event.target.value); setPage(0); }}>
            <option value="">All statuses</option><option value="true">Active</option><option value="false">Suspended</option>
          </select>
        </div>
      </div>
      {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
      <div aria-busy={pending}>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Account</TableHead><TableHead>Role</TableHead><TableHead>Department</TableHead>
            <TableHead>Status</TableHead><TableHead className="text-right">Access</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {accounts.slice(0, PAGE_SIZE).map((account) => (
              <TableRow key={account.id}>
                <TableCell><p className="font-medium">{account.name}</p><p className="text-xs text-muted-foreground">{account.email}</p></TableCell>
                <TableCell>{ROLE_LABELS[account.role]}{account.airline_code && ` · ${account.airline_code}`}</TableCell>
                <TableCell>{account.department || "—"}{account.job_title && <p className="text-xs text-muted-foreground">{account.job_title}</p>}</TableCell>
                <TableCell><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${account.active ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>
                  {account.active ? (account.pending_invite ? "Invited" : "Active") : "Suspended"}
                </span></TableCell>
                <TableCell className="text-right">{account.managed ? (
                  <Button variant="outline" size="sm" onClick={() => setEditing(account)} aria-label={`Edit access for ${account.name}`}>Edit access</Button>
                ) : <span className="text-xs text-muted-foreground">Protected</span>}</TableCell>
              </TableRow>
            ))}
            {!pending && accounts.length === 0 && <TableRow><TableCell colSpan={5}>No matching accounts.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
        <Button variant="outline" size="sm" disabled={page === 0 || pending} onClick={() => setPage(page - 1)}>Previous</Button>
        <span className="text-sm text-muted-foreground">Page {page + 1}</span>
        <Button variant="outline" size="sm" disabled={accounts.length <= PAGE_SIZE || pending} onClick={() => setPage(page + 1)}>Next</Button>
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => { if (!open && !saving) setEditing(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-popover">
          <DialogHeader>
            <DialogTitle>Manage account</DialogTitle>
            <DialogDescription>{editing?.email}</DialogDescription>
          </DialogHeader>
          {editing && (
            <form onSubmit={saveAccount} className="space-y-4">
              {[
                ["name", "Full name"], ["department", "Department"], ["job_title", "Job title"],
              ].map(([field, label]) => (
                <div key={field}>
                  <Label htmlFor={`staff-${field}`}>{label}</Label>
                  <Input id={`staff-${field}`} className="mt-1" value={editing[field] || ""} maxLength={80}
                    required={field === "name"} onChange={(event) => setEditing({ ...editing, [field]: event.target.value })} />
                </div>
              ))}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="account-role">Role</Label>
                  <select id="account-role" className={`mt-1 ${selectClass}`} value={editing.role}
                    onChange={(event) => setEditing({ ...editing, role: event.target.value })}>
                    {["customer", "airline_manager", "support"].map((role) => <option key={role} value={role} label={ROLE_LABELS[role]} />)}
                  </select>
                </div>
                <div>
                  <Label htmlFor="account-status">Status</Label>
                  <select id="account-status" className={`mt-1 ${selectClass}`} value={String(editing.active)}
                    onChange={(event) => setEditing({ ...editing, active: event.target.value === "true" })}>
                    <option value="true">Active</option><option value="false">Suspended</option>
                  </select>
                </div>
              </div>
              {editing.role === "airline_manager" && (
                <div>
                  <Label htmlFor="account-airline">Assigned airline</Label>
                  <select id="account-airline" required className={`mt-1 ${selectClass}`} value={editing.airline_code || ""}
                    onChange={(event) => setEditing({ ...editing, airline_code: event.target.value })}>
                    <option value="">Choose an airline</option>
                    {airlines.map((airline) => <option key={airline.code} value={airline.code} label={`${airline.name} (${airline.code})`} />)}
                  </select>
                </div>
              )}
              {editing.changes?.length > 0 && (
                <details className="rounded-lg border p-3 text-sm">
                  <summary className="cursor-pointer font-medium">Recent changes</summary>
                  <ul className="mt-2 space-y-2 text-muted-foreground">
                    {editing.changes.map((change) => (
                      <li key={change.at}>
                        {new Date(change.at).toLocaleString()} · {change.by} · {ROLE_LABELS[change.role]}
                        {change.active === false && " · Suspended"}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <DialogFooter>
                {editing.pending_invite && editing.active && editing.role !== "customer" && (
                  <Button variant="outline" type="button" disabled={saving} onClick={reissueInvite}>Renew invitation</Button>
                )}
                <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save account"}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={inviting} onOpenChange={(open) => { if (!saving) { setInviting(open); if (!open) setInviteLink(""); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-popover">
          <DialogHeader><DialogTitle>{inviteLink ? "Employee invitation ready" : "Invite employee"}</DialogTitle>
            <DialogDescription>{inviteLink ? "Share this one-time link privately. It expires in 48 hours." : "Choose the employee’s access before sharing their activation link."}</DialogDescription>
          </DialogHeader>
          {inviteLink ? (
            <div className="space-y-3">
              <Input aria-label="Employee activation link" value={inviteLink} readOnly onFocus={(event) => event.target.select()} />
              <Button onClick={async () => {
                try { await navigator.clipboard.writeText(inviteLink); toast.success("Invitation link copied"); }
                catch { toast.error("Couldn’t copy the link", { description: "Select the link and copy it manually." }); }
              }}>Copy invitation link</Button>
            </div>
          ) : (
            <form onSubmit={inviteEmployee} className="space-y-4">
              {[["name", "Full name", "text"], ["email", "Work email", "email"],
                ["department", "Department", "text"], ["job_title", "Job title", "text"]].map(([field, label, type]) => (
                <div key={field}><Label htmlFor={`invite-${field}`}>{label}</Label>
                  <Input id={`invite-${field}`} type={type} value={employee[field]} required={["name", "email"].includes(field)}
                    maxLength={field === "email" ? 254 : 80}
                    onChange={(event) => setEmployee({ ...employee, [field]: event.target.value })} /></div>
              ))}
              <div><Label htmlFor="invite-role">Role</Label>
                <select id="invite-role" className={selectClass} value={employee.role} onChange={(event) => setEmployee({ ...employee, role: event.target.value })}>
                  <option value="support">Support</option><option value="airline_manager">Airline manager</option>
                </select></div>
              {employee.role === "airline_manager" && <div><Label htmlFor="invite-airline">Airline</Label>
                <select id="invite-airline" className={selectClass} required value={employee.airline_code}
                  onChange={(event) => setEmployee({ ...employee, airline_code: event.target.value })}>
                  <option value="">Choose an airline</option>
                  {airlines.map((airline) => <option key={airline.code} value={airline.code} label={`${airline.name} (${airline.code})`} />)}
                </select></div>}
              <DialogFooter><Button type="submit" disabled={saving}>{saving ? "Creating…" : "Create invitation"}</Button></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
