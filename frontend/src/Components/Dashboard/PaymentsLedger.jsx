import { useCallback, useEffect, useState } from "react";
import { ReceiptIndianRupee, RefreshCw } from "lucide-react";
import { getPayments, handleAdminAuthFailure } from "../../lib/api";
import { currency, formatDate, paymentMethodLabel } from "../../lib/format";
import { DataTable } from "../UI/DataTable";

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

  const columns = [
    {
      key: "payment",
      header: "Payment",
      mobile: "title",
      className: "font-mono text-xs text-muted",
      cell: (payment) => (
        <span className="font-mono text-xs text-muted">
          {payment.id.slice(0, 8)}
        </span>
      ),
    },
    {
      key: "order",
      header: "Order",
      className: "font-mono text-xs text-muted",
      cell: (payment) => <span>{payment.orderId}</span>,
    },
    {
      key: "customer",
      header: "Customer",
      cell: (payment) => (
        <span className="text-ink">{payment.email || "Guest"}</span>
      ),
    },
    {
      key: "shipto",
      header: "Ship To",
      cell: (payment) => (
        <p className="max-w-[220px] break-words text-muted">
          {deliverySummary(payment)}
        </p>
      ),
    },
    {
      key: "product",
      header: "Product",
      cell: (payment) => (
        <p className="max-w-[220px] break-words text-muted">
          {itemsSummary(payment.items)}
        </p>
      ),
    },
    {
      key: "method",
      header: "Method",
      cell: (payment) => (
        <span className="text-muted">{paymentMethodLabel(payment.method)}</span>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (payment) => (
        <span className="font-bold text-ink">{currency(payment.amount)}</span>
      ),
    },
    {
      key: "date",
      header: "Date",
      className: "whitespace-nowrap",
      cell: (payment) => (
        <span className="text-xs text-muted">
          {formatDate(payment.createdAt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (payment) => (
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            StatusTone[payment.status] || "bg-mist text-muted"
          }`}
        >
          {payment.status}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      header={
        <>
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
            className="inline-flex h-9 items-center gap-2 self-start rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-ink active:scale-95 sm:self-auto"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </>
      }
      columns={columns}
      rows={payments}
      loading={loading && payments.length === 0}
      error={error}
      onRetry={fetchPayments}
      ariaLabel="Payment ledger"
      label="payments"
      maxHeightClass="max-h-[560px]"
      minWidthClass="min-w-[860px]"
      empty={{
        icon: <ReceiptIndianRupee className="h-7 w-7" />,
        title: "No payments yet",
        description:
          "Payments appear here as soon as a customer checks out.",
      }}
    />
  );
};

export default PaymentsLedger;
