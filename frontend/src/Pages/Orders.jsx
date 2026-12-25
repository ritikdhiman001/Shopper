import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Package, PackageCheck, Truck } from "lucide-react";
import { useShop } from "../Context/ShopState";
import {
  currency,
  formatDate,
  ORDER_STATUS,
  paymentMethodLabel,
} from "../lib/format";
import { Button, Container, EmptyState } from "../Components/UI/Primitives";
import { optimizeImage } from "../lib/image";
import { usePageMeta } from "../hooks/usePageMeta";

const TIMELINE = ["PLACED", "PACKED", "SHIPPED", "DELIVERED"];

const Orders = () => {
  usePageMeta({
    title: "My orders",
    description:
      "Track your Shopper orders, review delivery details and follow every step from placed to delivered.",
  });
  const { orders, updateOrderStatus } = useShop();
  const [params] = useSearchParams();
  const placedId = params.get("placed");
  const [expanded, setExpanded] = useState(placedId);

  useEffect(() => {
    if (placedId) setExpanded(placedId);
  }, [placedId]);

  if (!orders.length) {
    return (
      <Container className="py-16">
        <h1 className="sr-only">My orders</h1>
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
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        My orders
      </h1>
      <p className="mt-2 text-sm text-muted">
        {orders.length} order{orders.length === 1 ? "" : "s"} placed
      </p>

      <div className="mt-8 flex flex-col gap-4">
        {orders.map((order) => {
          const stage = TIMELINE.indexOf(order.status);
          const status = ORDER_STATUS[order.status] || ORDER_STATUS.PLACED;
          const open = expanded === order.id;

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
                    {order.id}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Placed {formatDate(order.createdAt)} ·{" "}
                    {order.items.length} item
                    {order.items.length === 1 ? "" : "s"}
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
                  <div className="flex items-center gap-2">
                    {TIMELINE.map((step, i) => (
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
                          {ORDER_STATUS[step].label}
                        </span>
                        {i < TIMELINE.length - 1 ? (
                          <span className="h-px flex-1 bg-line" />
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 divide-y divide-line rounded-2xl border border-line">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center gap-3 p-3">
                        <img
                          src={optimizeImage(item.image, 120)}
                          alt={item.name}
                          loading="lazy"
                          className="h-14 w-12 rounded-xl object-cover"
                        />
                        <span className="flex-1 truncate text-sm font-medium">
                          {item.name}
                        </span>
                        <span className="text-sm text-muted">
                          ×{item.qty}
                        </span>
                        <span className="font-display text-sm font-bold">
                          {currency(item.price * item.qty)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {order.address ? (
                    <p className="mt-4 text-xs text-muted">
                      Delivering to{" "}
                      {order.customer?.name || order.customer?.fullName || "you"}{" "}
                      — {order.address}
                    </p>
                  ) : null}

                  {order.payment ? (
                    <p className="mt-1 text-xs text-muted">
                      {order.payment === "cod"
                        ? "Cash on delivery"
                        : order.paymentStatus === "PAID"
                          ? "Payment verified"
                          : order.paymentStatus === "PENDING"
                            ? "Payment awaiting confirmation"
                            : "Payment recorded"}{" "}
                      via {order.paymentLabel || paymentMethodLabel(order.payment)}
                    </p>
                  ) : null}

                  {order.paymentStatus === "UNRECORDED" ? (
                    <p className="mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-600 dark:text-amber-400">
                      Payment could not be recorded for this order. Our team
                      will follow up to confirm the payment.
                    </p>
                  ) : null}

                  <div className="mt-5 flex flex-wrap gap-2">
                    {stage < TIMELINE.length - 1 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateOrderStatus(order.id, TIMELINE[stage + 1])
                        }
                      >
                        {stage === 0 ? (
                          <PackageCheck size={14} />
                        ) : stage === 1 ? (
                          <Truck size={14} />
                        ) : (
                          <Package size={14} />
                        )}
                        Mark as {ORDER_STATUS[TIMELINE[stage + 1]].label.toLowerCase()}
                      </Button>
                    ) : null}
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
