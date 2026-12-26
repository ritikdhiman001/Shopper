import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowUpRight,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Package,
  ReceiptIndianRupee,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";
import ThemeToggle from "../UI/ThemeToggle";
import NotificationBell from "./NotificationBell";
import { useNotificationCount } from "../../hooks/useNotificationCount";

const NAV = [
  {
    to: "/admin",
    label: "Overview",
    hint: "Store at a glance",
    Icon: LayoutDashboard,
    end: true,
  },
  {
    to: "/admin/orders",
    label: "Orders",
    hint: "Fulfilment & tracking",
    Icon: ShoppingBag,
  },
  {
    to: "/admin/products",
    label: "Products",
    hint: "Catalogue & stock",
    Icon: Package,
  },
  { to: "/admin/users", label: "Customers", hint: "Accounts", Icon: Users },
  {
    to: "/admin/reviews",
    label: "Reviews",
    hint: "Moderation",
    Icon: MessageSquare,
  },
  {
    to: "/admin/sales",
    label: "Sales",
    hint: "Analytics & revenue",
    Icon: ReceiptIndianRupee,
  },
  {
    to: "/admin/emails",
    label: "Email",
    hint: "Alerts & delivery",
    Icon: Mail,
  },
];

const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user")) || null;
  } catch {
    return null;
  }
};

const AdminSidebar = () => {
  const [open, setOpen] = useState(false);
  const [user] = useState(readUser);
  const location = useLocation();
  const { count: unreadCount, refresh: refreshNotifications } =
    useNotificationCount();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new Event("auth-change"));
    window.location.href = "/adminlogin";
  };

  const isActive = (to, end) =>
    end ? location.pathname === to : location.pathname.startsWith(to);

  const brand = (
    <Link
      to="/admin"
      className="flex items-center gap-2.5"
      aria-label="Shopper admin home"
    >
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-solid font-display text-lg font-bold text-white">
        S
      </span>
      <span>
        <span className="block font-display text-lg font-bold leading-none tracking-tight text-ink">
          SHOPPER
        </span>
        <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.24em] text-faint">
          Admin studio
        </span>
      </span>
    </Link>
  );

  const nav = (
    <nav className="flex flex-col gap-1" aria-label="Admin">
      {NAV.map(({ to, label, hint, Icon, end }) => {
        const active = isActive(to, end);
        return (
          <Link
            key={to}
            to={to}
            aria-current={active ? "page" : undefined}
            className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-200 ${
              active
                ? "bg-ink text-on-ink"
                : "text-muted hover:bg-mist hover:text-ink"
            }`}
          >
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${
                active
                  ? "bg-on-ink/10 text-on-ink"
                  : "bg-mist text-ink group-hover:bg-surface"
              }`}
            >
              <Icon size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-tight">
                {label}
              </span>
              <span
                className={`block truncate text-[11px] ${
                  active ? "text-on-ink/60" : "text-faint"
                }`}
              >
                {hint}
              </span>
            </span>
            {active ? (
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex items-center justify-between rounded-xl border border-line bg-mist/60 px-3 py-2">
        <span className="text-xs font-semibold text-ink">Theme</span>
        <ThemeToggle />
      </div>
      {user ? (
        <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand/10 font-display text-sm font-bold uppercase text-brand-text">
            {(user.name || user.email || "A").slice(0, 1)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">
              {user.name || "Administrator"}
            </span>
            <span className="block truncate text-[11px] text-faint">
              {user.email || "Admin account"}
            </span>
          </span>
        </div>
      ) : null}
      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-muted transition-colors hover:bg-mist hover:text-ink"
      >
        <ArrowUpRight size={14} /> View storefront
      </Link>
      <button
        type="button"
        onClick={logout}
        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/10"
      >
        <LogOut size={14} /> Sign out
      </button>
    </div>
  );

  return (
    <>
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-line bg-surface/90 px-4 py-3 backdrop-blur-xl lg:hidden">
        {brand}
        <div className="flex items-center gap-2">
          <NotificationBell count={unreadCount} onChanged={refreshNotifications} />
          <button
            type="button"
            aria-label="Toggle admin menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="grid h-9 w-9 place-items-center rounded-full border border-line text-ink"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button
            type="button"
            aria-label="Close admin menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 h-full w-full animate-fade cursor-default bg-overlay backdrop-blur-sm"
          />
          <aside className="absolute inset-y-0 left-0 flex w-[86%] max-w-xs animate-rise flex-col bg-surface p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              {brand}
              <button
                type="button"
                aria-label="Close admin menu"
                onClick={() => setOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-mist"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-7 flex min-h-0 flex-1 flex-col overflow-y-auto">
              {nav}
              {footer}
            </div>
          </aside>
        </div>
      ) : null}

      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col border-r border-line bg-surface p-5 lg:flex">
        <div className="flex items-center justify-between px-1">
          {brand}
          <NotificationBell count={unreadCount} onChanged={refreshNotifications} />
        </div>
        <div className="mt-8 flex min-h-0 flex-1 flex-col overflow-y-auto">
          {nav}
          {footer}
        </div>
      </aside>
    </>
  );
};

export default AdminSidebar;
