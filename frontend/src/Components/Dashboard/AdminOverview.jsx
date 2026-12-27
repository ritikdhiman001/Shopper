import { useCallback, useEffect, useState } from "react";
import { api, authHeader, getPayments, handleAdminAuthFailure } from "../../lib/api";
import {
  Baby,
  CircleUser,
  Mars,
  Venus,
  Shirt,
  IndianRupee,
  RefreshCw,
} from "lucide-react";
import { currency } from "../../lib/format";
import { Spinner, StatCard, Button } from "../UI/Primitives";
import { usePageMeta } from "../../hooks/usePageMeta";

const ICONS = {
  men: Mars,
  women: Venus,
  kids: Baby,
  products: Shirt,
  users: CircleUser,
  revenue: IndianRupee,
};

const AdminOverview = () => {
  usePageMeta({ title: "Admin overview", noindex: true });
  const [overview, setOverview] = useState({
    totalMen: 0,
    totalUser: 0,
    totalWomen: 0,
    totalKids: 0,
    totalClothes: 0,
  });
  const [revenue, setRevenue] = useState(0);
  const [revenueError, setRevenueError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchOverview = useCallback(async () => {
    try {
<<<<<<< HEAD
      const token = localStorage.getItem("token");
      const res = await axios.get(
        import.meta.env.VITE_API_URL + "/api/admin/overviewdata",
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      setOverview(res.data.data || res.data);
    } catch (error) {
      console.error("Fetch error:", error);

      if (error.response && error.response.status === 401) {
        localStorage.removeItem("token");
        window.location.href = "/adminlogin";
      } else {
        toast.error("Failed to fetch overview");
      }
=======
      setError("");
      setLoading(true);
      const res = await api.get("/admin/overviewdata", authHeader());
      const payload = res?.data || res || {};
      setOverview({
        totalMen: Number(payload.totalMen) || 0,
        totalWomen: Number(payload.totalWomen) || 0,
        totalKids: Number(payload.totalKids) || 0,
        totalUser: Number(payload.totalUser) || 0,
        totalClothes: Number(payload.totalClothes) || 0,
      });
    } catch (err) {
      // Only bounce to the login screen on an auth failure — a transient
      // network error should not sign the admin out.
      if (handleAdminAuthFailure(err)) return;
      setError(err.message || "Could not load dashboard data");
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Revenue is best effort — the payments table may not be migrated yet.
  const fetchRevenue = useCallback(async () => {
    try {
      setRevenueError("");
      const res = await getPayments();
      setRevenue(Number(res.totalAmount) || 0);
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      // Show the failure rather than silently rendering "₹0" revenue.
      setRevenue(null);
      setRevenueError(
        err.message || "Revenue could not be loaded — is the database migrated?",
      );
    }
  }, []);

  useEffect(() => {
    fetchOverview();
    fetchRevenue();
  }, [fetchOverview, fetchRevenue]);

  const refresh = () => Promise.all([fetchOverview(), fetchRevenue()]);

  const cards = [
    { label: "Men Products", value: overview.totalMen, icon: ICONS.men },
    { label: "Women Products", value: overview.totalWomen, icon: ICONS.women },
    { label: "Kids Products", value: overview.totalKids, icon: ICONS.kids },
    { label: "Total Products", value: overview.totalClothes, icon: ICONS.products },
    { label: "Total Users", value: overview.totalUser, icon: ICONS.users },
    {
      label: "Revenue",
      value: revenue === null ? "—" : currency(revenue),
      icon: ICONS.revenue,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Overview
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted">
            A snapshot of your catalogue, customers and sales.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex min-h-60 items-center justify-center text-muted">
          <Spinner className="h-8 w-8" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6">
          <p className="font-semibold text-red-600 dark:text-red-400">{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink"
          >
            <RefreshCw size={15} /> Try again
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ label, value, icon: Icon }) => (
            <div key={label}>
              <StatCard
                label={label}
                value={value}
                icon={<Icon size={18} />}
              />
              {label === "Revenue" && revenueError ? (
                <p className="mt-2 px-1 text-xs text-amber-700">{revenueError}</p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminOverview;
