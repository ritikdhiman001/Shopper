import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, ReceiptIndianRupee, RefreshCw } from "lucide-react";
import { getPayments, handleAdminAuthFailure } from "../../lib/api";
import {
  currency,
  formatDate,
  paymentMethodLabel,
} from "../../lib/format";
import { usePageMeta } from "../../hooks/usePageMeta";

const StatusTone = {
  PAID: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  PENDING: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  FAILED: "bg-red-500/10 text-red-600 dark:text-red-400",
};

const Sales = () => {
  usePageMeta({ title: "Admin payments", noindex: true });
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Finance
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Payments
          </h1>
          <p className="mt-1 text-sm text-muted">
            {totals.totalPayments} payment
            {totals.totalPayments === 1 ? "" : "s"} recorded ·{" "}
            {currency(totals.totalAmount)} revenue
            {truncated ? ` · showing the latest ${payments.length}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={fetchPayments}
          className="inline-flex h-10 items-center gap-2 self-start rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink active:scale-95"
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead className="sticky top-0 z-10 bg-mist">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-muted">
                <th className="px-5 py-4">Payment</th>
                <th className="px-5 py-4">Order</th>
                <th className="px-5 py-4">Customer</th>
                <th className="px-5 py-4">Ship To</th>
                <th className="px-5 py-4">Product</th>
                <th className="px-5 py-4">Method</th>
                <th className="px-5 py-4 text-right">Amount</th>
                <th className="px-5 py-4">Date</th>
                <th className="px-5 py-4">Status</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="px-6 py-20 text-center">
                    <LoaderCircle className="mx-auto h-9 w-9 animate-spin text-muted" />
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
                      <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-mist text-muted">
                        <ReceiptIndianRupee className="h-7 w-7" />
                      </div>
                      <h3 className="font-display font-semibold text-ink">
                        No payments yet
                      </h3>
                      <p className="mt-1 text-sm text-muted">
                        Payments appear here as soon as a customer checks out.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                payments.map((payment) => (
                  <tr
                    key={payment.id}
                    className="border-b border-line text-sm transition-colors last:border-0 hover:bg-mist/60"
                  >
                    <td className="px-5 py-4 font-mono text-xs text-muted">
                      {payment.id.slice(0, 8)}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-muted">
                      {payment.orderId}
                    </td>
                    <td className="px-5 py-4 text-ink">
                      {payment.email || "Guest"}
                    </td>
                    <td className="px-5 py-4 text-muted">
                      <p className="max-w-[220px] truncate">
                        {deliverySummary(payment)}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-muted">
                      <p className="max-w-[220px] truncate">
                        {itemsSummary(payment.items)}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-muted">
                      {paymentMethodLabel(payment.method)}
                    </td>
                    <td className="px-5 py-4 text-right font-bold text-ink">
                      {currency(payment.amount)}
                    </td>
                    <td className="px-5 py-4 text-xs text-muted">
                      {formatDate(payment.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          StatusTone[payment.status] ||
                          "bg-mist text-muted"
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
