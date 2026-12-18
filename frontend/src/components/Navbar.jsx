import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { Button } from "@/components/ui/button";
import { Moon, Sun, Plane, LogOut, LayoutDashboard, User } from "lucide-react";
import { ROLE_LABELS } from "@/lib/roles";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-50 glass border-b border-border/60">
      <div className="max-w-7xl mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-1.5">
        <Link to="/" data-testid="nav-logo" className="flex shrink-0 items-center gap-1.5 sm:gap-2 group">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-primary text-primary-foreground grid place-items-center shadow-md group-hover:-translate-y-0.5 transition-transform">
            <Plane className="w-5 h-5" strokeWidth={2.5} />
          </div>
          <div className="font-display whitespace-nowrap text-base sm:text-xl font-bold tracking-tight">
            SkyBook <span className="text-accent">Pro</span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
          <Link to="/" className="hover:text-primary transition-colors" data-testid="nav-home">Home</Link>
          <Link to="/flights" className="hover:text-primary transition-colors" data-testid="nav-flights">Flights</Link>
          <Link to="/coupons" className="hover:text-primary transition-colors" data-testid="nav-coupons">Offers</Link>
          {user && user.role === "admin" && (
            <Link to="/admin" className="hover:text-primary transition-colors" data-testid="nav-admin">Admin</Link>
          )}
          {user?.role === "airline_manager" && (
            <Link to="/admin/manage" className="hover:text-primary transition-colors" data-testid="nav-airline">Airline operations</Link>
          )}
          {(user?.role === "support" || user?.role === "admin") && (
            <Link to="/support" className="hover:text-primary transition-colors" data-testid="nav-support">Support</Link>
          )}
        </nav>

        <div className="flex items-center gap-1 sm:gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            data-testid="theme-toggle"
            aria-label="Toggle theme"
            className="w-8 sm:w-10 rounded-full"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="max-w-[140px] truncate rounded-full px-3 sm:px-4" data-testid="user-menu-trigger">
                  <User className="w-4 h-4 mr-2" /> {user.name?.split(" ")[0] || "Account"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 bg-popover">
                <DropdownMenuLabel>
                  <div className="font-medium">{user.name}</div>
                  <div className="text-xs text-muted-foreground">{user.email}</div>
                  <div className="mt-1 text-xs text-primary">{ROLE_LABELS[user.role]}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="menu-dashboard" onClick={() => navigate("/dashboard")}>
                  <LayoutDashboard className="w-4 h-4 mr-2" /> Dashboard
                </DropdownMenuItem>
                {user.role === "admin" && (
                  <DropdownMenuItem data-testid="menu-admin" onClick={() => navigate("/admin")}>
                    <LayoutDashboard className="w-4 h-4 mr-2" /> Admin Panel
                  </DropdownMenuItem>
                )}
                {["admin", "airline_manager"].includes(user.role) && (
                  <DropdownMenuItem data-testid="menu-manage" onClick={() => navigate("/admin/manage")}>
                    <LayoutDashboard className="w-4 h-4 mr-2" /> {user.role === "admin" ? "Manage data" : "Airline operations"}
                  </DropdownMenuItem>
                )}
                {["admin", "support"].includes(user.role) && (
                  <DropdownMenuItem data-testid="menu-support" onClick={() => navigate("/support")}>
                    <LayoutDashboard className="w-4 h-4 mr-2" /> Support workspace
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="menu-logout" onClick={logout}>
                  <LogOut className="w-4 h-4 mr-2" /> Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" onClick={() => navigate("/login")} data-testid="nav-login" className="rounded-full px-2.5 sm:px-4">Login</Button>
              <Button onClick={() => navigate("/register")} data-testid="nav-register" className="rounded-full px-2.5 sm:px-4">Sign up</Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
