import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, ReceiptIndianRupee } from "lucide-react";
import { getPayments, handleAdminAuthFailure } from "../../lib/api";
import {
  currency,
  formatDate,
  paymentMethodLabel,
} from "../../lib/format";

const StatusTone = {
  PAID: "bg-emerald-50 text-emerald-700",
  PENDING: "bg-amber-50 text-amber-700",
  FAILED: "bg-red-50 text-red-700",
};

const Sales = () => {
  const [payments, setPayments] = useState([]);
  const [totals, setTotals] = useState({
    totalAmount: 0,
    totalPayments: 0,
    hasMore: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getPayments();
      setPayments(Array.isArray(res.data) ? res.data : []);
      setTotals({
        totalAmount: Number(res.totalAmount) || 0,
        totalPayments: Number(res.totalPayments) || 0,
        hasMore: Boolean(res.hasMore),
      });
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      setError(
        err.message ||
          "Payments could not be loaded. Make sure the payments table exists on the database.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const itemsSummary = (items) => {
    if (!Array.isArray(items) || !items.length) return "—";
    const names = items.map((item) => item.name).filter(Boolean);
    if (!names.length) return `${items.length} item${items.length === 1 ? "" : "s"}`;
    return names.length > 2
      ? `${names.slice(0, 2).join(", ")} +${names.length - 2} more`
      : names.join(", ");
  };

  const deliverySummary = (payment) => {
    const place = [payment.city, payment.state, payment.zip]
      .filter(Boolean)
      .join(", ");
    return [payment.name, place].filter(Boolean).join(" · ") || "—";
  };

  // The API returns the newest N payments but totals across all of them, so
  // the header says explicitly when the list is only a partial view.
  const truncated =
    totals.hasMore || totals.totalPayments > payments.length;

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-3 py-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-bold">Payments</h1>
          <p className="mt-1 text-sm text-gray-500">
            {totals.totalPayments} payment
            {totals.totalPayments === 1 ? "" : "s"} recorded ·{" "}
            {currency(totals.totalAmount)} revenue
            {truncated ? ` · showing the latest ${payments.length}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={fetchPayments}
          className="self-start rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold transition-colors hover:border-black active:scale-95"
        >
          Refresh
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 shadow-sm">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead className="sticky top-0 bg-gray-50">
              <tr className="text-[15px] font-bold uppercase">
                <th className="px-6 py-5">Payment Id</th>
                <th className="px-6 py-5">Order</th>
                <th className="px-6 py-5">Customer</th>
                <th className="px-6 py-5">Ship To</th>
                <th className="px-6 py-5">Product</th>
                <th className="px-6 py-5">Method</th>
                <th className="px-6 py-5 text-right">Amount</th>
                <th className="px-6 py-5">Date</th>
                <th className="px-6 py-5">Status</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="px-6 py-20 text-center">
                    <LoaderCircle className="mx-auto h-10 w-10 animate-spin text-black" />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="9" className="px-6 py-20 text-center">
                    <p className="font-semibold text-red-600">{error}</p>
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan="9" className="px-6 py-20 text-center">
                    <div className="flex flex-col items-center">
                      <div className="mb-4 rounded-full bg-gray-100 p-4">
                        <ReceiptIndianRupee className="h-8 w-8" />
                      </div>
                      <h3>No payments yet</h3>
                      <p className="mt-1 text-sm text-gray-500">
                        Payments appear here as soon as a customer checks out.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                payments.map((payment) => (
                  <tr
                    key={payment.id}
                    className="group border-b border-gray-200 text-[15px] transition-all duration-200 hover:bg-gray-50/80"
                  >
                    <td className="px-6 py-4 font-mono text-xs">
                      {payment.id.slice(0, 8)}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs">
                      {payment.orderId}
                    </td>
                    <td className="px-6 py-4">{payment.email || "Guest"}</td>
                    <td className="px-6 py-4">
                      <p className="max-w-[220px] truncate">
                        {deliverySummary(payment)}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="max-w-[220px] truncate">
                        {itemsSummary(payment.items)}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      {paymentMethodLabel(payment.method)}
                    </td>
                    <td className="px-6 py-4 text-right font-bold">
                      {currency(payment.amount)}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {formatDate(payment.createdAt)}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          StatusTone[payment.status] || "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {payment.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Sales;
