import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Heart, Package, Truck } from "lucide-react";
import { getMyOrders } from "../../lib/api";
import { currency, formatDate, ORDER_STATUS } from "../../lib/format";
import { asRecordList } from "../../lib/profile";
import { Button, EmptyState, Skeleton } from "../UI/Primitives";

const statusMeta = (status) => ORDER_STATUS[status] || ORDER_STATUS.PLACED;

/**
 * A compact order history for the profile dashboard.
 *
 * The orders come from the customer's own account, so no guest data is shown.
 * Each row links to the full tracking timeline, and to the courier's own
 * tracking page when the order has been shipped.
 */
export default function OrdersPanel({ limit = 5 }) {
  const [orders, setOrders] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    getMyOrders({ limit: 50 })
      .then((res) => {
        if (!active) return;
        setOrders(asRecordList(res?.data));
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Could not load your orders");
        setOrders([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Only the rows that actually carry an order are shown.
  const list = useMemo(
    () => (orders || []).filter((order) => order.id || order.orderNumber),
    [orders],
  );

  if (loading) {
    return (
      <div className="grid gap-3">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-20 w-full" />
        ))}
      </div>
    );
  }

  if (!list.length) {
    return (
      <EmptyState
        icon={<Package size={34} className="text-faint" />}
        title="No orders yet"
        description="Once you place an order it will appear here with live tracking."
        action={
          <Link to="/shop" className="mt-3">
            <Button>Start shopping</Button>
          </Link>
        }
      />
    );
  }

  const visible = list.slice(0, limit);

  return (
    <div className="grid gap-3">
      {error ? (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-medium text-red-600">
          {error}
        </p>
      ) : null}

      {visible.map((order) => {
        const status = statusMeta(order.status);
        const trackingUrl = order.shipment?.trackingUrl || "";

        return (
          <article
            key={order.id}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-ink/20 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-ink">
                {order.orderNumber || order.id}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Placed {formatDate(order.createdAt)} ·{" "}
                {order.items?.length || 0} item
                {order.items?.length === 1 ? "" : "s"}
              </p>
              <p className="mt-1 text-xs text-faint">
                {order.shipment?.courierName
                  ? `${order.shipment.courierName}${
                      order.shipment.trackingNumber
                        ? ` · ${order.shipment.trackingNumber}`
                        : ""
                    }`
                  : order.shipment?.estimatedDelivery
                    ? `Arriving ${formatDate(order.shipment.estimatedDelivery)}`
                    : "Tracking updates appear once your order ships."}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${status.tone}`}
              >
                {status.label}
              </span>
              <span className="font-display text-base font-bold text-ink">
                {currency(order.total)}
              </span>
              {trackingUrl ? (
                <a
                  href={trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-ink transition-colors hover:bg-mist"
                >
                  <ExternalLink size={13} /> Track
                </a>
              ) : (
                <Link
                  to={`/orders?placed=${order.id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-ink transition-colors hover:bg-mist"
                >
                  <Truck size={13} /> Track order
                </Link>
              )}
            </div>
          </article>
        );
      })}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Link to="/orders">
          <Button variant="outline" size="sm">
            View all orders
          </Button>
        </Link>
        <Link to="/wishlist">
          <Button variant="ghost" size="sm">
            <Heart size={14} /> Wishlist
          </Button>
        </Link>
      </div>
    </div>
  );
}
