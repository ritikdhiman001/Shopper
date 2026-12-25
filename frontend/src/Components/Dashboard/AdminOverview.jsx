import { useCallback, useEffect, useState } from "react";
import { api, authHeader, getPayments } from "../../lib/api";
import {
  LoaderCircle,
  Baby,
  CircleUser,
  Mars,
  Venus,
  Shirt,
  IndianRupee,
} from "lucide-react";
import { currency } from "../../lib/format";

const AdminOverview = () => {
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
      const res = await api.get("/admin/overviewdata", authHeader());
      setOverview((prev) => ({ ...prev, ...(res.data || res) }));
    } catch (err) {
      // Only bounce to the login screen on an auth failure — a transient
      // network error should not sign the admin out.
      if (err.status === 401 || err.status === 403) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.href = "/adminlogin";
        return;
      }
      setError(err.message || "Could not load dashboard data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Revenue is best effort — the payments table may not be migrated yet.
  useEffect(() => {
    let active = true;
    getPayments()
      .then((res) => {
        if (active) setRevenue(Number(res.totalAmount) || 0);
      })
      .catch(() => {
        if (active) setRevenue(0);
      });
    return () => {
      active = false;
    };
  }, []);

  const cards = [
    {
      label: "Total Men Products",
      value: overview.totalMen,
      Icon: Mars,
    },
    {
      label: "Total Women Products",
      value: overview.totalWomen,
      Icon: Venus,
    },
    {
      label: "Total Kids Products",
      value: overview.totalKids,
      Icon: Baby,
    },
    {
      label: "Total Products",
      value: overview.totalClothes,
      Icon: Shirt,
    },
    {
      label: "Total Users",
      value: overview.totalUser,
      Icon: CircleUser,
    },
    {
      label: "Revenue",
      value: currency(revenue),
      Icon: IndianRupee,
    },
  ];

  return (
    <div className="p-4 sm:p-6">
      <div className="py-5">
        <h1 className="text-3xl font-bold">Dashboard Overview</h1>
      </div>

      {loading ? (
        <div className="flex min-h-50 items-center justify-center">
          <LoaderCircle className="h-10 w-10 animate-spin text-black" />
        </div>
      ) : error ? (
        <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-6">
          <p className="font-semibold text-red-700">{error}</p>
          <button
            type="button"
            onClick={fetchOverview}
            className="mt-3 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100"
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(({ label, value, Icon }) => (
            <div
              key={label}
              className="rounded-xl border border-transparent bg-white p-6 shadow transition-all hover:border-black"
            >
              <h2 className="flex items-center justify-start gap-4 font-medium text-gray-600">
                {label} <Icon size={25} />
              </h2>
              <p className="text-2xl font-bold">{value}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminOverview;
