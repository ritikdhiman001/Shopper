import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, LoaderCircle, Package, XCircle } from "lucide-react";
import { useShop } from "../Context/ShopState";
import {
  currency,
  formatDate,
  ORDER_STATUS,
  ORDER_TIMELINE,
  orderStage,
  paymentMethodLabel,
} from "../lib/format";
import { getMyOrders } from "../lib/api";
import { Button, Container, EmptyState } from "../Components/UI/Primitives";
import { optimizeImage } from "../lib/image";
import { usePageMeta } from "../hooks/usePageMeta";

const statusMeta = (status) => ORDER_STATUS[status] || ORDER_STATUS.PLACED;

const Orders = () => {
  usePageMeta({
    title: "My orders",
    description:
      "Track your Shopper orders, review delivery details and follow every step from placed to delivered.",
  });
  const { orders: localOrders, user } = useShop();
  const [params] = useSearchParams();
  const placedId = params.get("placed");
  const [expanded, setExpanded] = useState(placedId);

  // Orders for a signed-in shopper come from the backend. Guests fall back to
  // the orders kept in this browser, so checkout still works without an
  // account.
  const [serverOrders, setServerOrders] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!user) {
      setServerOrders(null);
      setError("");
      return undefined;
    }

    let active = true;
    setIsLoading(true);
    setError("");
    getMyOrders({ limit: 100 })
      .then((res) => {
        if (!active) return;
        setServerOrders(Array.isArray(res?.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active) return;
        // An expired session should not blank the page — show what we have.
        if (err?.status === 401) {
          setServerOrders(null);
          return;
        }
        setError(err.message || "Could not load your orders");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, refreshKey]);

  useEffect(() => {
    if (placedId) setExpanded(placedId);
  }, [placedId]);

  const orders = useMemo(() => {
    if (!serverOrders) return localOrders;
    // Merge any guest orders still stored in this browser that the account
    // does not know about, keyed by id so nothing is shown twice.
    const known = new Set(serverOrders.map((order) => order.id));
    const extras = localOrders.filter(
      (order) => !known.has(order.id) && !order.userId,
    );
    return [...serverOrders, ...extras];
  }, [serverOrders, localOrders]);

  if (isLoading && !orders.length) {
    return (
      <Container className="flex min-h-[50vh] items-center justify-center py-16">
        <LoaderCircle className="h-9 w-9 animate-spin text-muted" />
        <span className="sr-only">Loading your orders</span>
      </Container>
    );
  }

  if (!orders.length) {
    return (
      <Container className="py-16">
        <h1 className="sr-only">My orders</h1>
        {error ? (
          <p className="mx-auto mb-6 max-w-md rounded-2xl bg-red-500/10 px-4 py-3 text-center text-sm font-medium text-red-600">
            {error}
          </p>
        ) : null}
        <EmptyState
          icon={<Package size={34} className="text-faint" />}
          title="No orders yet"
          headingLevel={2}
          description="When you place an order, you can track it here."
          action={
            <Link to="/shop" className="mt-3">
              <Button>Start shopping</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  return (
    <Container className="py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            My orders
          </h1>
          <p className="mt-2 text-sm text-muted">
            {orders.length} order{orders.length === 1 ? "" : "s"} placed
            {user ? " · synced with your account" : ""}
          </p>
        </div>
        {error ? (
          <button
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            className="text-sm font-semibold text-brand-text hover:underline"
          >
            Could not refresh — try again
          </button>
        ) : null}
      </div>

      <div className="mt-8 flex flex-col gap-4">
        {orders.map((order) => {
          const status = statusMeta(order.status);
          const open = expanded === order.id;
          const cancelled = order.status === "CANCELLED";
          const stage = orderStage(order.status);
          const reference = order.orderNumber || order.id;

          return (
            <article
              key={order.id}
              className="overflow-hidden rounded-3xl border border-line bg-surface"
            >
              <button
                type="button"
                onClick={() => setExpanded(open ? null : order.id)}
                className="flex w-full flex-wrap items-center justify-between gap-4 p-5 text-left transition-colors hover:bg-mist/50"
              >
                <div>
                  <p className="font-display text-base font-semibold">
                    {reference}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Placed {formatDate(order.createdAt)} ·{" "}
                    {order.items?.length || 0} item
                    {order.items?.length === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${status.tone}`}
                  >
                    {status.label}
                  </span>
                  <span className="font-display text-lg font-bold">
                    {currency(order.total)}
                  </span>
                </div>
              </button>

              {open ? (
                <div className="animate-rise border-t border-line p-5">
                  {cancelled ? (
                    <div className="mb-5 flex items-center gap-2 rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-medium text-red-600">
                      <XCircle size={16} /> This order was cancelled.
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      {ORDER_TIMELINE.map((step, i) => (
                        <div key={step} className="flex flex-1 items-center gap-2">
                          <span
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[10px] font-bold transition-colors ${
                              i <= stage
                                ? "bg-ink text-on-ink"
                                : "bg-mist text-faint"
                            }`}
                          >
                            {i <= stage ? <Check size={13} /> : i + 1}
                          </span>
                          <span
                            className={`hidden text-[11px] font-semibold uppercase tracking-wide sm:block ${
                              i <= stage ? "text-ink" : "text-faint"
                            }`}
                          >
                            {statusMeta(step).label}
                          </span>
                          {i < ORDER_TIMELINE.length - 1 ? (
                            <span className="h-px flex-1 bg-line" />
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-5 divide-y divide-line rounded-2xl border border-line">
                    {(order.items || []).map((item, index) => (
                      <div
                        key={item.id || `${item.name}-${index}`}
                        className="flex items-center gap-3 p-3"
                      >
                        {item.image ? (
                          <img
                            src={optimizeImage(item.image, 120)}
                            alt={item.name}
                            loading="lazy"
                            className="h-14 w-12 rounded-xl object-cover"
                          />
                        ) : (
                          <span className="grid h-14 w-12 place-items-center rounded-xl bg-mist text-faint">
                            <Package size={18} />
                          </span>
                        )}
                        <span className="flex-1 truncate text-sm font-medium">
                          {item.name}
                        </span>
                        <span className="text-sm text-muted">
                          ×{item.qty}
                        </span>
                        <span className="font-display text-sm font-bold">
                          {currency(
                            item.lineTotal ?? Number(item.price) * item.qty,
                          )}
                        </span>
                      </div>
                    ))}
                  </div>

                  {order.address ? (
                    <p className="mt-4 text-xs text-muted">
                      Delivering to{" "}
                      {order.customer?.name ||
                        order.customer?.fullName ||
                        "you"}{" "}
                      — {order.address}
                    </p>
                  ) : null}

                  {order.payment ? (
                    <p className="mt-1 text-xs text-muted">
                      {order.paymentStatus === "PAID"
                        ? "Payment verified"
                        : order.payment === "cod"
                          ? "Cash on delivery"
                          : order.paymentStatus === "PENDING"
                            ? "Payment awaiting confirmation"
                            : "Payment recorded"}{" "}
                      via {paymentMethodLabel(order.payment)}
                    </p>
                  ) : null}

                  {Array.isArray(order.events) && order.events.length ? (
                    <div className="mt-5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                        Timeline
                      </p>
                      <ol className="mt-2 space-y-2">
                        {order.events.map((event) => (
                          <li
                            key={event.id}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <span className="font-semibold text-ink">
                              {statusMeta(event.status).label}
                            </span>
                            <span className="text-faint">
                              {formatDate(event.createdAt)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}

                  <div className="mt-5 flex flex-wrap gap-2">
                    <Link to="/shop">
                      <Button size="sm" variant="ghost">
                        Shop again
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </Container>
  );
};

export default Orders;
