import {
  CalendarDays,
  Check,
  ExternalLink,
  Package,
  Truck,
  XCircle,
} from "lucide-react";
import {
  formatDate,
  formatDateTime,
  ORDER_STATUS,
} from "../../lib/format";
import {
  buildTrackingTimeline,
  hasShipment,
} from "../../lib/orderTracking";

const statusMeta = (status) => ORDER_STATUS[status] || ORDER_STATUS.PLACED;

const InfoCell = ({ icon, label, value, children }) => (
  <div className="min-w-0">
    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
      {icon}
      {label}
    </p>
    <div className="mt-0.5 text-sm font-medium text-ink">
      {children ?? value ?? <span className="text-faint">—</span>}
    </div>
  </div>
);

/**
 * The premium tracking block shown on customer order details and in the admin
 * studio. It renders only real shipment data — there is no simulated courier
 * location.
 */
const OrderTracking = ({ order = {}, className = "" }) => {
  const shipment = order.shipment || {};
  const cancelled = order.status === "CANCELLED";
  const meta = statusMeta(order.status);
  const stages = buildTrackingTimeline({
    status: order.status,
    events: order.events,
    shipment,
    placedAt: order.createdAt,
  });
  const reachedCount = stages.filter((stage) => stage.reached).length;
  const progress = Math.round((reachedCount / stages.length) * 100);
  const shipmentKnown =
    hasShipment(shipment) ||
    Boolean(shipment.estimatedDelivery || shipment.shippedAt || shipment.deliveredAt);

  return (
    <div
      data-testid="order-tracking"
      className={`rounded-2xl border border-line bg-surface p-4 sm:p-5 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Delivery tracking
          </p>
          <div className="mt-1 flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${meta.tone}`}>
              {meta.label}
            </span>
            {order.status === "DELIVERED" && shipment.deliveredAt ? (
              <span className="text-xs text-muted">
                Delivered {formatDate(shipment.deliveredAt)}
              </span>
            ) : shipment.estimatedDelivery && !cancelled ? (
              <span className="text-xs text-muted">
                Arriving {formatDate(shipment.estimatedDelivery)}
              </span>
            ) : null}
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">
            Progress
          </p>
          <p className="font-display text-sm font-bold text-ink">
            {reachedCount}/{stages.length} stages
          </p>
        </div>
      </div>

      {cancelled ? (
        <div className="mt-4 flex items-start gap-2 rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-medium text-red-600 dark:text-red-400">
          <XCircle size={16} className="mt-0.5 shrink-0" />
          This order was cancelled. No further delivery updates will follow.
        </div>
      ) : (
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-line">
          <span
            className="block h-full rounded-full bg-brand transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {shipmentKnown && !cancelled ? (
        <div className="mt-4 grid gap-4 rounded-2xl border border-line bg-mist/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoCell
            icon={<Truck size={12} className="text-brand-text" />}
            label="Courier"
            value={shipment.courierName}
          />
          <InfoCell
            icon={<Package size={12} className="text-brand-text" />}
            label="Tracking ID"
          >
            {shipment.trackingNumber ? (
              <span className="break-all font-mono text-[13px]">
                {shipment.trackingNumber}
              </span>
            ) : (
              <span className="text-faint">—</span>
            )}
          </InfoCell>
          <InfoCell
            icon={<CalendarDays size={12} className="text-brand-text" />}
            label="Estimated delivery"
            value={
              shipment.estimatedDelivery
                ? formatDate(shipment.estimatedDelivery)
                : null
            }
          />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">
              Track parcel
            </p>
            <div className="mt-1">
              {shipment.trackingUrl ? (
                <a
                  href={shipment.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-on-ink transition-colors hover:bg-ink-soft"
                >
                  Open tracking <ExternalLink size={12} />
                </a>
              ) : (
                <span className="text-sm text-faint">No link provided</span>
              )}
            </div>
          </div>
        </div>
      ) : !cancelled ? (
        <p className="mt-4 rounded-2xl bg-mist/60 px-4 py-3 text-xs text-muted">
          Tracking details will appear here once your parcel is handed to the
          courier.
        </p>
      ) : null}

      <ol className="mt-5" aria-label="Order tracking timeline">
        {stages.map((stage, index) => {
          const last = index === stages.length - 1;
          const nextReached = stages[index + 1]?.reached;
          return (
            <li key={stage.key} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors ${
                    stage.reached
                      ? stage.current
                        ? "bg-brand-solid text-white"
                        : "bg-ink text-on-ink"
                      : "border border-line bg-surface text-faint"
                  }`}
                >
                  {stage.reached ? (
                    <Check size={14} />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  )}
                </span>
                {!last ? (
                  <span
                    className={`my-1 min-h-6 w-0.5 flex-1 ${
                      nextReached ? "bg-ink" : "bg-line"
                    }`}
                  />
                ) : null}
              </div>
              <div className={`min-w-0 flex-1 ${last ? "pb-0" : "pb-4"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <p
                    className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${
                      stage.reached ? "text-ink" : "text-faint"
                    }`}
                  >
                    {stage.label}
                    {stage.current && !cancelled ? (
                      <span className="rounded-full bg-brand-solid/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-text">
                        Current
                      </span>
                    ) : null}
                  </p>
                  {stage.at ? (
                    <span className="text-[11px] font-medium text-faint">
                      {formatDateTime(stage.at)}
                    </span>
                  ) : null}
                </div>
                {stage.reached && stage.description ? (
                  <p className="mt-0.5 text-xs text-muted">{stage.description}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default OrderTracking;
