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

const PieChart = ({ slices }) => {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  let acc = 0;
  const r = 60;
  const cx = 80;
  const cy = 80;
  const paths = slices.map((s, i) => {
    const start = (acc / total) * 2 * Math.PI;
    acc += s.value;
    const end = (acc / total) * 2 * Math.PI;
    const x1 = cx + r * Math.cos(start);
    const y1 = cy + r * Math.sin(start);
    const x2 = cx + r * Math.cos(end);
    const y2 = cy + r * Math.sin(end);
    const large = end - start > Math.PI ? 1 : 0;
    return (
      <path
        key={i}
        d={`M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${large},1 ${x2},${y2} Z`}
        fill={s.color}
      />
    );
  });
  return (
    <svg viewBox="0 0 160 160" className="h-40 w-40">
      {paths}
    </svg>
  );
};

const BarChart = ({ bars }) => {
  const max = Math.max(...bars.map((b) => b.value), 1);
  return (
    <div className="flex items-end gap-3 h-40">
      {bars.map((b, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1">
          <div
            className="w-full rounded-t-md"
            style={{
              height: `${(b.value / max) * 100}%`,
              background: b.color,
              minHeight: b.value ? 4 : 0,
            }}
          />
          <span className="text-[10px] text-muted">{b.label}</span>
        </div>
      ))}
    </div>
  );
};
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchOverview = useCallback(async () => {
    try {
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
      const res = await getPayments();
      setRevenue(Number(res.totalAmount) || 0);
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      setRevenue(null);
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
        <>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ label, value, icon: Icon }) => (
            <div key={label}>
              <StatCard
                label={label}
                value={value}
                icon={<Icon size={18} />}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-ink">Product mix</h3>
            <div className="mt-3 flex items-center gap-6">
              <PieChart
                slices={[
                  { value: overview.totalMen, color: "#3b82f6", label: "Men" },
                  { value: overview.totalWomen, color: "#ec4899", label: "Women" },
                  { value: overview.totalKids, color: "#22c55e", label: "Kids" },
                ]}
              />
              <div className="flex flex-col gap-2 text-sm">
                {[
                  { label: "Men", value: overview.totalMen, color: "#3b82f6" },
                  { label: "Women", value: overview.totalWomen, color: "#ec4899" },
                  { label: "Kids", value: overview.totalKids, color: "#22c55e" },
                ].map((s) => (
                  <div key={s.label} className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ background: s.color }}
                    />
                    <span className="text-muted">{s.label}</span>
                    <span className="ml-auto font-semibold text-ink">{s.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-ink">Overview bars</h3>
            <div className="mt-3">
              <BarChart
                bars={[
                  { label: "Men", value: overview.totalMen, color: "#3b82f6" },
                  { label: "Women", value: overview.totalWomen, color: "#ec4899" },
                  { label: "Kids", value: overview.totalKids, color: "#22c55e" },
                  { label: "Users", value: overview.totalUser, color: "#f59e0b" },
                ]}
              />
            </div>
          </div>
        </div>
        </>
      )}
    </div>
  );
};

export default AdminOverview;
