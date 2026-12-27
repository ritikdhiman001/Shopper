import { useCallback, useEffect, useState } from "react";
import { ReceiptIndianRupee, RefreshCw } from "lucide-react";
import { getPayments, handleAdminAuthFailure } from "../../lib/api";
import { currency, formatDate, paymentMethodLabel } from "../../lib/format";
import DataTable, { StatusBadge } from "../UI/DataTable";

const StatusTone = {
  PAID: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  PENDING: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  FAILED: "bg-red-500/10 text-red-600 dark:text-red-400",
};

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

/**
 * The full, all-time payment ledger. This is the original payments view,
 * kept intact below the period analytics so every recorded payment remains
 * inspectable.
 */
const PaymentsLedger = () => {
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

  const truncated = totals.hasMore || totals.totalPayments > payments.length;

  return (
    <DataTable
      tableLabel="Payment ledger"
      rows={payments}
      loading={loading}
      error={error}
      onRetry={fetchPayments}
      empty={{
        icon: ReceiptIndianRupee,
        title: "No payments yet",
        description: "Payments appear here as soon as a customer checks out.",
      }}
      header={
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Payment ledger
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              All-time records · {totals.totalPayments} payment
              {totals.totalPayments === 1 ? "" : "s"} ·{" "}
              {currency(totals.totalAmount)}
              {truncated ? ` · showing the latest ${payments.length}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={fetchPayments}
            className="inline-flex h-9 items-center gap-2 self-start rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-ink active:scale-95"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      }
      columns={[
        {
          key: "payment",
          header: "Payment",
          render: (payment) => (
            <span className="font-mono text-xs text-muted">
              {payment.id.slice(0, 8)}
            </span>
          ),
        },
        {
          key: "order",
          header: "Order",
          className: "hidden 2xl:table-cell",
          render: (payment) => (
            <span className="font-mono text-xs text-muted">
              {payment.orderId}
            </span>
          ),
        },
        {
          key: "customer",
          header: "Customer",
          render: (payment) => (
            <span className="block max-w-52 truncate">
              {payment.email || "Guest"}
            </span>
          ),
        },
        {
          key: "shipTo",
          header: "Ship To",
          className: "hidden 2xl:table-cell",
          render: (payment) => (
            <p className="max-w-52 truncate text-muted">
              {deliverySummary(payment)}
            </p>
          ),
        },
        {
          key: "product",
          header: "Product",
          className: "hidden 2xl:table-cell",
          render: (payment) => (
            <p className="max-w-52 truncate text-muted">
              {itemsSummary(payment.items)}
            </p>
          ),
        },
        {
          key: "method",
          header: "Method",
          className: "hidden xl:table-cell",
          render: (payment) => (
            <span className="whitespace-nowrap text-muted">
              {paymentMethodLabel(payment.method)}
            </span>
          ),
        },
        {
          key: "amount",
          header: "Amount",
          align: "right",
          render: (payment) => (
            <span className="whitespace-nowrap font-semibold text-ink">
              {currency(payment.amount)}
            </span>
          ),
        },
        {
          key: "date",
          header: "Date",
          className: "hidden xl:table-cell",
          render: (payment) => (
            <span className="whitespace-nowrap text-xs text-muted">
              {formatDate(payment.createdAt)}
            </span>
          ),
        },
        {
          key: "status",
          header: "Status",
          render: (payment) => (
            <StatusBadge
              className={StatusTone[payment.status] || "bg-mist text-muted"}
            >
              {payment.status}
            </StatusBadge>
          ),
        },
      ]}
      renderMobileItem={(payment) => (
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {payment.email || "Guest"}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted">
                {payment.id.slice(0, 8)} · {payment.orderId}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <span className="font-semibold text-ink">
                {currency(payment.amount)}
              </span>
              <StatusBadge
                className={StatusTone[payment.status] || "bg-mist text-muted"}
              >
                {payment.status}
              </StatusBadge>
            </div>
          </div>
          <dl className="grid grid-cols-1 gap-1.5 border-t border-line pt-3 text-xs">
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-faint">Method</dt>
              <dd className="min-w-0 text-muted">
                {paymentMethodLabel(payment.method)}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-faint">Date</dt>
              <dd className="min-w-0 text-muted">
                {formatDate(payment.createdAt)}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-faint">Ship to</dt>
              <dd className="min-w-0 text-muted">
                {deliverySummary(payment)}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-faint">Product</dt>
              <dd className="min-w-0 text-muted">
                {itemsSummary(payment.items)}
              </dd>
            </div>
          </dl>
        </div>
      )}
      minHeightClass=""
    />
  );
};

export default PaymentsLedger;
