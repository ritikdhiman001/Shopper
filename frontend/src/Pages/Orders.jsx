import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, Download, LoaderCircle, Package, Truck } from "lucide-react";
import { useShop } from "../Context/ShopState";
import {
  currency,
  formatDate,
  paymentMethodLabel,
  statusMeta,
} from "../lib/format";
import { downloadOrderInvoice, getMyOrders } from "../lib/api";
import { Button, Container, EmptyState } from "../Components/UI/Primitives";
import Collapse from "../Components/UI/Collapse";
import OrderTracking from "../Components/Orders/OrderTracking";
import { optimizeImage } from "../lib/image";
import { usePageMeta } from "../hooks/usePageMeta";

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
  const [trackTarget, setTrackTarget] = useState("");

  // Orders for a signed-in shopper come from the backend. Guests fall back to
  // the orders kept in this browser, so checkout still works without an
  // account.
  const [serverOrders, setServerOrders] = useState(null);
  const [downloadingId, setDownloadingId] = useState("");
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

  // Scroll to the tracking panel after a Track order action expands a card.
  useEffect(() => {
    if (!trackTarget || expanded !== trackTarget) return undefined;
    const timer = setTimeout(() => {
      document
        .getElementById(`tracking-${trackTarget}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTrackTarget("");
    }, 120);
    return () => clearTimeout(timer);
  }, [trackTarget, expanded]);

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
          const reference = order.orderNumber || order.id;

          const toggle = () => setExpanded(open ? null : order.id);
          const track = () => {
            setExpanded(order.id);
            setTrackTarget(order.id);
          };

          return (
            <article
              key={order.id}
              className="overflow-hidden rounded-3xl border border-line bg-surface"
            >
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <button
                  type="button"
                  onClick={toggle}
                  aria-expanded={open}
                  className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-semibold">
                      {reference}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      Placed {formatDate(order.createdAt)} ·{" "}
                      {order.items?.length || 0} item
                      {order.items?.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 sm:gap-4">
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

                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  {order.status !== "CANCELLED" ? (
                    <button
                      type="button"
                      onClick={track}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-ink hover:bg-mist"
                    >
                      <Truck size={15} className="text-brand-text" /> Track order
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={downloadingId === order.id}
                    onClick={async () => {
                      setDownloadingId(order.id);
                      try {
                        const blob = await downloadOrderInvoice(order.id);
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `Invoice-${order.orderNumber || order.id}.pdf`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        setTimeout(() => URL.revokeObjectURL(url), 0);
                      } catch (err) {
                        console.error("Invoice download failed:", err);
                        toast.error("Could not download invoice");
                      } finally {
                        setDownloadingId("");
                      }
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-ink hover:bg-mist disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {downloadingId === order.id ? (
                      <>
                        <LoaderCircle size={15} className="animate-spin" /> Downloading…
                      </>
                    ) : (
                      <>
                        <Download size={15} className="text-brand-text" /> Download Invoice
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label={open ? "Hide order details" : "Show order details"}
                    aria-expanded={open}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:text-ink"
                  >
                    <ChevronDown
                      size={16}
                      className={`transition-transform duration-200 motion-reduce:transition-none ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>
              </div>

              <Collapse open={open}>
                <div className="border-t border-line p-5">
                  <div id={`tracking-${order.id}`}>
                    <OrderTracking order={order} />
                  </div>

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
                        <span className="text-sm text-muted">×{item.qty}</span>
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

                  <div className="mt-5 flex flex-wrap gap-2">
                    <Link to="/shop">
                      <Button size="sm" variant="ghost">
                        Shop again
                      </Button>
                    </Link>
                  </div>
                </div>
                </Collapse>
            </article>
          );
        })}
      </div>
    </Container>
  );
};

export default Orders;
