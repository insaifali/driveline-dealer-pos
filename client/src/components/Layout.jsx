import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Icon from "./Icon";
import { Toasts, initials } from "./ui";
import { useAuthStore } from "../store/authStore";
import { ROLE_LABELS } from "../lib/constants";

const NAV = [
  { group: "Selling" },
  { to: "/sale", icon: "sale", label: "New sale", minRole: "SALES" },
  { to: "/sales", icon: "receipt", label: "Sales & invoices", minRole: "SALES" },
  { to: "/customers", icon: "users", label: "Customers", minRole: "SALES" },
  { group: "Showroom" },
  { to: "/vehicles", icon: "car", label: "Vehicle stock", minRole: "SALES" },
  { to: "/dashboard", icon: "chart", label: "Dashboard", minRole: "MANAGER" },
  { group: "System" },
  { to: "/settings", icon: "settings", label: "Settings", minRole: "SALES" },
  { to: "/help", icon: "help", label: "Help", minRole: "SALES" },
];

const TITLES = {
  "/sale": "New sale",
  "/sales": "Sales & invoices",
  "/customers": "Customers",
  "/vehicles": "Vehicle stock",
  "/dashboard": "Dashboard",
  "/settings": "Settings",
  "/help": "Help",
};

function useOnline() {
  const [online, setOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="clock">
      <strong>{now.toLocaleTimeString("en-LK", { hour: "2-digit", minute: "2-digit", hour12: false })}</strong>
      <span>{now.toLocaleDateString("en-LK", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
    </div>
  );
}

export default function Layout() {
  const user = useAuthStore((s) => s.user);
  const hasRole = useAuthStore((s) => s.hasRole);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnline();

  const items = NAV.filter((n) => n.group || hasRole(n.minRole));
  // Hide a group heading if every link under it is hidden.
  const visible = items.filter((n, i) => !n.group || (items[i + 1] && !items[i + 1].group));

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Icon name="car" size={20} strokeWidth={2} />
          </div>
          <div className="brand-text">
            <div className="brand-name">DriveLine</div>
            <div className="brand-sub">Dealer POS</div>
          </div>
        </div>
        <nav>
          {visible.map((n) =>
            n.group ? (
              <div className="nav-group" key={n.group}>
                {n.group}
              </div>
            ) : (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`} title={n.label}>
                <Icon name={n.icon} />
                <span>{n.label}</span>
              </NavLink>
            ),
          )}
        </nav>
        <div className="sidebar-foot">
          <div className="avatar">{initials(user?.name)}</div>
          <div className="sidebar-user">
            <strong>{user?.name}</strong>
            <span>{ROLE_LABELS[user?.role] || user?.role}</span>
          </div>
          <button
            className="icon-btn"
            title="Sign out"
            aria-label="Sign out"
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
          >
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-title">{TITLES[location.pathname] || "DriveLine"}</div>
          <div className="topbar-spacer" />
          <span className={`pill ${online ? "pill-ok" : "pill-off"}`} title={online ? "Cloud backup will sync" : "Working offline — sales are saved on this computer"}>
            <Icon name={online ? "wifi" : "wifiOff"} size={14} />
            {online ? "Online" : "Offline"}
          </span>
          <Clock />
        </header>
        <div className="content">
          <Outlet />
        </div>
      </div>
      <Toasts />
    </div>
  );
}
