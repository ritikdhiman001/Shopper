import { FIELD_FOCUS_RING } from "../../lib/fieldStyles";
import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  LoaderCircle,
  Package,
  PackageSearch,
  Search,
  Truck,
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  getAdminOrders,
  handleAdminAuthFailure,
  updateAdminOrderShipment,
  updateAdminOrderStatus,
} from "../../lib/api";
import {
  currency,
  formatDate,
  ORDER_STATUS,
  ORDER_TIMELINE,
  paymentMethodLabel,
} from "../../lib/format";
import { normaliseShipmentForm } from "../../lib/orderTracking";
import { fieldClass } from "../UI/Primitives";
import Select from "../UI/Select";
import OrderTracking from "../Orders/OrderTracking";
import { usePageMeta } from "../../hooks/usePageMeta";
import { optimizeImage } from "../../lib/image";
import DataTable, {
  Pagination,
  StatusBadge,
  TableActionButton,
} from "../UI/DataTable";

const LIMIT = 20;

const STATUS_OPTIONS = [
  "PLACED",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
];

const statusMeta = (status) => ORDER_STATUS[status] || ORDER_STATUS.PLACED;

/** The statuses an order may legitimately move to. */
const nextStatuses = (status) => {
  if (!status || status === "DELIVERED" || status === "CANCELLED") return [];
  const index = ORDER_TIMELINE.indexOf(status);
  const forward = index >= 0 ? ORDER_TIMELINE.slice(index + 1) : ORDER_TIMELINE;
  return [...forward, "CANCELLED"];
};

const toDateInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

/** Inline form for courier, tracking link and estimated delivery. */
const ShipmentEditor = ({ order, busy, onSave }) => {
  const [form, setForm] = useState(() => ({
    courierName: order.shipment?.courierName || "",
    trackingNumber: order.shipment?.trackingNumber || "",
    trackingUrl: order.shipment?.trackingUrl || "",
    estimatedDelivery: toDateInput(order.shipment?.estimatedDelivery),
  }));
  const [error, setError] = useState("");

  const update = (key) => (event) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    const parsed = normaliseShipmentForm(form);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setError("");
    await onSave(order, parsed.data);
  };

  const disabled = busy || order.status === "CANCELLED";

  return (
    <div className="mt-4 rounded-xl border border-line bg-surface p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <Truck size={13} className="text-brand-text" /> Shipment details
      </p>
      <form onSubmit={submit} className="mt-2 grid gap-2.5 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">
            Courier
          </span>
          <input
            value={form.courierName}
            onChange={update("courierName")}
            maxLength={80}
            disabled={disabled}
            placeholder="Blue Dart"
            className={fieldClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">
            Tracking number
          </span>
          <input
            value={form.trackingNumber}
            onChange={update("trackingNumber")}
            maxLength={80}
            disabled={disabled}
            placeholder="BD-123456"
            className={fieldClass}
          />
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">
            Tracking URL
          </span>
          <input
            value={form.trackingUrl}
            onChange={update("trackingUrl")}
            disabled={disabled}
            placeholder="https://courier.example/track/BD-123456"
            className={fieldClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">
            Estimated delivery
          </span>
          <input
            type="date"
            value={form.estimatedDelivery}
            onChange={update("estimatedDelivery")}
            disabled={disabled}
            className={fieldClass}
          />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={disabled}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-on-ink transition-colors hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <>
                <LoaderCircle size={15} className="animate-spin" /> Saving…
              </>
            ) : (
              "Save shipment"
            )}
          </button>
        </div>
      </form>
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>
      ) : order.status === "CANCELLED" ? (
        <p className="mt-1.5 text-xs text-muted">
          Shipment details cannot be added to a cancelled order.
        </p>
      ) : null}
    </div>
  );
};

const AdminOrders = () => {
  usePageMeta({ title: "Admin orders", noindex: true });

  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busyId, setBusyId] = useState("");
  const [shipmentBusyId, setShipmentBusyId] = useState("");
  const [openId, setOpenId] = useState("");

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError("");
    getAdminOrders({ q: query, status, page, limit: LIMIT })
      .then((res) => {
        if (!active) return;
        setData(Array.isArray(res?.data) ? res.data : []);
        setPagination(res?.pagination ?? null);
      })
      .catch((err) => {
        if (!active) return;
        if (handleAdminAuthFailure(err)) return;
        setError(err.message || "Failed to load orders");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, status, page, refreshKey]);

  const refresh = () => setRefreshKey((value) => value + 1);

  const submitSearch = (event) => {
    event.preventDefault();
    setQuery(term.trim());
    setPage(1);
  };

  const changeStatus = async (order, next) => {
    if (!next) return;
    setBusyId(order.id);
    try {
      const res = await updateAdminOrderStatus(order.id, next);
      const updated = res?.data;
      setData((prev) =>
        prev.map((row) =>
          row.id === order.id ? { ...row, ...(updated || {}), status: next } : row,
        ),
      );
      toast.success(
        `Order ${order.orderNumber || order.id} moved to ${statusMeta(next).label}`,
      );
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not update the order");
    } finally {
      setBusyId("");
    }
  };

  const saveShipment = async (order, payload) => {
    setShipmentBusyId(order.id);
    try {
      const res = await updateAdminOrderShipment(order.id, payload);
      const updated = res?.data;
      if (updated) {
        setData((prev) =>
          prev.map((row) => (row.id === order.id ? { ...row, ...updated } : row)),
        );
      }
      toast.success("Shipment details saved");
      return true;
    } catch (err) {
      if (handleAdminAuthFailure(err)) return false;
      toast.error(err.message || "Could not save shipment details");
      return false;
    } finally {
      setShipmentBusyId("");
    }
  };

  const total = pagination?.total ?? data.length;
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  const summary = useMemo(() => {
    if (!pagination) return null;
    return `${total} order${total === 1 ? "" : "s"}`;
  }, [pagination, total]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Fulfilment
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Orders
          </h1>
          <p className="mt-1 text-sm text-muted">
            Search every order, add shipment details and move it through
            fulfilment.
          </p>
        </div>
        {summary ? (
          <div className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink">
            <Package size={17} className="text-muted" />
            {summary}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={submitSearch} className="relative flex-1 sm:max-w-sm">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search order, name, email, tracking…"
            aria-label="Search orders"
            className={`h-10 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-sm text-ink outline-none ${FIELD_FOCUS_RING}`}
          />
        </form>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
          <button
            type="button"
            onClick={() => {
              setStatus("all");
              setPage(1);
            }}
            aria-pressed={status === "all"}
            className={`h-9 rounded-full px-3.5 text-sm font-semibold transition-colors ${
              status === "all"
                ? "bg-ink text-on-ink"
                : "border border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            All
          </button>
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setStatus(option);
                setPage(1);
              }}
              aria-pressed={status === option}
              className={`h-9 rounded-full px-3.5 text-sm font-semibold transition-colors ${
                status === option
                  ? "bg-ink text-on-ink"
                  : "border border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {statusMeta(option).label}
            </button>
          ))}
        </div>
      </div>

      <DataTable
        tableLabel="Orders"
        rows={data}
        rowKey={(order) => order.id}
        loading={isLoading}
        error={error}
        onRetry={refresh}
        empty={{
          icon: PackageSearch,
          title: "No orders found",
          description:
            query || status !== "all"
              ? "Nothing matches these filters — try widening them."
              : "New orders will appear here as shoppers check out.",
        }}
        isRowExpanded={(order) => openId === order.id}
        renderExpanded={(order) => (
          <OrderDetails
            order={order}
            shipmentBusy={shipmentBusyId === order.id}
            onSaveShipment={saveShipment}
          />
        )}
        columns={[
          {
            key: "order",
            header: "Order",
            render: (order) => (
              <div className="min-w-0">
                <p className="font-semibold text-ink">
                  {order.orderNumber || order.id}
                </p>
                <p className="text-xs text-faint">
                  {formatDate(order.createdAt)}
                </p>
                {order.shipment?.trackingNumber ? (
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-muted">
                    <Truck size={11} className="shrink-0 text-brand-text" />
                    <span className="truncate">
                      {order.shipment.courierName
                        ? `${order.shipment.courierName} · `
                        : ""}
                      {order.shipment.trackingNumber}
                    </span>
                  </p>
                ) : null}
              </div>
            ),
          },
          {
            key: "customer",
            header: "Customer",
            className: "hidden xl:table-cell",
            render: (order) => (
              <div className="min-w-0">
                <p className="max-w-44 truncate font-medium text-ink">
                  {order.customer?.name || "Guest"}
                </p>
                <p className="max-w-44 truncate text-xs text-faint">
                  {order.customer?.email || order.customer?.phone || "—"}
                </p>
              </div>
            ),
          },
          {
            key: "payment",
            header: "Payment",
            className: "hidden 2xl:table-cell",
            render: (order) => (
              <div>
                <p className="text-ink">
                  {paymentMethodLabel(order.payment) || "—"}
                </p>
                <p className="text-xs text-faint">
                  {order.paymentStatus || "—"}
                </p>
              </div>
            ),
          },
          {
            key: "total",
            header: "Total",
            align: "right",
            render: (order) => (
              <span className="whitespace-nowrap font-display font-bold text-ink">
                {currency(order.total)}
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (order) => {
              const meta = statusMeta(order.status);
              return (
                <StatusBadge className={meta.tone}>{meta.label}</StatusBadge>
              );
            },
          },
          {
            key: "update",
            header: "Update",
            className: "w-36",
            render: (order) => {
              const options = nextStatuses(order.status);
              const busy = busyId === order.id;
              if (!options.length) {
                return <span className="text-xs text-faint">Final</span>;
              }
              return (
                <Select
                  value=""
                  disabled={busy}
                  onChange={(next) => {
                    if (next) changeStatus(order, next);
                  }}
                  options={[
                    { value: "", label: busy ? "Updating…" : "Move to…" },
                    ...options.map((option) => ({
                      value: option,
                      label: statusMeta(option).label,
                    })),
                  ]}
                  ariaLabel={`Update status for ${order.orderNumber || order.id}`}
                  className="w-fit"
                  height="h-9"
                  buttonClassName="px-2 font-semibold disabled:opacity-50"
                />
              );
            },
          },
          {
            key: "expand",
            header: "",
            align: "right",
            className: "w-16",
            render: (order) => {
              const isOpen = openId === order.id;
              return (
                <TableActionButton
                  label={isOpen ? "Hide order details" : "Show order details"}
                  title={isOpen ? "Hide details" : "Show details"}
                  onClick={() => setOpenId(isOpen ? "" : order.id)}
                >
                  <ChevronDown
                    size={16}
                    className={`transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </TableActionButton>
              );
            },
          },
        ]}
        renderMobileItem={(order) => {
          const meta = statusMeta(order.status);
          const isOpen = openId === order.id;
          const options = nextStatuses(order.status);
          const busy = busyId === order.id;
          return (
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-all font-semibold text-ink">
                    {order.orderNumber || order.id}
                  </p>
                  <p className="text-xs text-faint">
                    {formatDate(order.createdAt)}
                  </p>
                  {order.shipment?.trackingNumber ? (
                    <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-muted">
                      <Truck size={11} className="shrink-0 text-brand-text" />
                      {order.shipment.courierName
                        ? `${order.shipment.courierName} · `
                        : ""}
                      {order.shipment.trackingNumber}
                    </p>
                  ) : null}
                </div>
                <StatusBadge className={meta.tone}>{meta.label}</StatusBadge>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {order.customer?.name || "Guest"}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {order.customer?.email || order.customer?.phone || "—"}
                  </p>
                  <p className="mt-0.5 text-xs text-faint">
                    {paymentMethodLabel(order.payment) || "—"} ·{" "}
                    {order.paymentStatus || "—"}
                  </p>
                </div>
                <p className="shrink-0 font-display text-base font-bold text-ink">
                  {currency(order.total)}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                {options.length ? (
                  <Select
                    value=""
                    disabled={busy}
                    onChange={(next) => {
                      if (next) changeStatus(order, next);
                    }}
                    options={[
                      { value: "", label: busy ? "Updating…" : "Move to…" },
                      ...options.map((option) => ({
                        value: option,
                        label: statusMeta(option).label,
                      })),
                    ]}
                    ariaLabel={`Update status for ${
                      order.orderNumber || order.id
                    }`}
                    className="w-fit"
                    height="h-9"
                    buttonClassName="px-3 font-semibold disabled:opacity-50"
                  />
                ) : (
                  <span className="text-xs text-faint">Final status</span>
                )}
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? "" : order.id)}
                  aria-expanded={isOpen}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-ink"
                >
                  {isOpen ? "Hide details" : "Show details"}
                  <ChevronDown
                    size={14}
                    className={`transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>
            </div>
          );
        }}
      />

      <Pagination
        page={pagination?.page ?? page}
        totalPages={totalPages}
        total={total}
        hasMore={Boolean(pagination?.hasMore)}
        loading={isLoading}
        onPrevious={() => setPage((value) => Math.max(1, value - 1))}
        onNext={() => setPage((value) => value + 1)}
      />
    </div>
  );
};

const OrderDetails = ({ order, shipmentBusy, onSaveShipment }) => (
  <div className="grid gap-5 lg:grid-cols-2">
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
        Items
      </p>
      <div className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
        {(order.items || []).map((item, index) => (
          <div
            key={item.id || `${item.name}-${index}`}
            className="flex items-center gap-3 p-2.5"
          >
            {item.image ? (
              <img
                src={optimizeImage(item.image, 80)}
                alt={item.name}
                loading="lazy"
                className="h-10 w-9 rounded-lg object-cover"
              />
            ) : null}
            <span className="flex-1 truncate text-sm font-medium">
              {item.name}
            </span>
            <span className="text-xs text-muted">×{item.qty}</span>
            <span className="font-display text-sm font-bold">
              {currency(item.lineTotal ?? item.price * item.qty)}
            </span>
          </div>
        ))}
      </div>
      {order.address ? (
        <p className="mt-3 text-xs text-muted">
          Deliver to {order.customer?.name || "customer"} — {order.address}
        </p>
      ) : null}

      <ShipmentEditor
        key={order.id}
        order={order}
        busy={shipmentBusy}
        onSave={onSaveShipment}
      />
    </div>

    <div>
      <OrderTracking order={order} />
    </div>
  </div>
);

export default AdminOrders;
