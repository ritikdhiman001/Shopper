import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, Package, ReceiptIndianRupee, Users, LogOut, Menu, X } from "lucide-react";

const NAV = [
  { to: "/admin", label: "Dashboard", Icon: LayoutDashboard, end: true },
  { to: "/admin/users", label: "Users", Icon: Users },
  { to: "/admin/products", label: "Products", Icon: Package },
  { to: "/admin/sales", label: "Sales", Icon: ReceiptIndianRupee },
];

const AdminSidebar = () => {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new Event("auth-change"));
    window.location.href = "/adminlogin";
  };

  const nav = (
    <nav className="flex flex-col gap-3">
      {NAV.map(({ to, label, Icon, end }) => (
        <Link
          key={to}
          to={to}
          end={end}
          className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 font-medium transition-all active:scale-95 ${
            location.pathname === to
              ? "bg-brand text-white"
              : "bg-white text-black hover:bg-gray-100"
          }`}
        >
          <Icon size={18} />
          {label}
        </Link>
      ))}
      <button
        type="button"
        onClick={logout}
        className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700"
      >
        <LogOut size={18} />
        Logout
      </button>
    </nav>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center justify-between bg-black px-4 py-3 lg:hidden">
        <h2 className="text-lg font-bold text-white">Admin Panel</h2>
        <button
          type="button"
          aria-label="Toggle admin menu"
          onClick={() => setOpen((v) => !v)}
          className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-white"
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close admin menu"
            className="absolute inset-0 h-full w-full cursor-default bg-black/50"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-x-0 top-0 bg-black p-5 pt-16 shadow-2xl">
            {nav}
          </div>
        </div>
      ) : null}

      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 space-y-6 bg-black p-6 lg:block">
        <h2 className="text-center text-2xl font-bold text-white">Admin Panel</h2>
        <div className="pt-4">{nav}</div>
      </aside>
    </>
  );
};

export default AdminSidebar;
