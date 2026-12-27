import { FIELD_FOCUS_RING } from "../../lib/fieldStyles";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";
import { useShop } from "../../Context/ShopState";
import { currency, FREE_SHIPPING_THRESHOLD, MAX_QUANTITY } from "../../lib/format";
import { Button, Container, EmptyState } from "../UI/Primitives";
import { optimizeImage } from "../../lib/image";

export const CartItems = () => {
  const {
    cartDetails,
    setQuantity,
    subtotal,
    shipping,
    discount,
    total,
    coupon,
    applyCoupon,
    removeCoupon,
  } = useShop();

  const [code, setCode] = useState("");
  const [message, setMessage] = useState(null);

  const handleApply = (e) => {
    e.preventDefault();
    const result = applyCoupon(code);
    setMessage(result);
    if (result.ok) setCode("");
  };

  if (cartDetails.length === 0) {
    return (
      <Container className="py-16">
        <h1 className="sr-only">Your bag</h1>
        <EmptyState
          icon={<ShoppingBag size={34} className="text-faint" />}
          title="Your bag is empty"
          headingLevel={2}
          description="Once you add something you love, it will show up here."
          action={
            <Link to="/shop" className="mt-3">
              <Button>Continue shopping</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  return (
    <Container className="py-10 sm:py-14">
      <div className="grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Your bag
          </h1>
          <p className="mt-2 text-sm text-muted">
            {cartDetails.length} item{cartDetails.length === 1 ? "" : "s"} reserved
            for you
          </p>

          <div className="mt-6 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
            {cartDetails.map(({ product, qty }) => (
              <div
                key={product.id}
                className="flex gap-4 p-4 transition-colors hover:bg-mist/50 sm:p-5"
              >
                <Link to={`/product/${product.id}`} className="shrink-0">
                  <img
                    src={optimizeImage(product.image, 200)}
                    alt={product.name}
                    loading="lazy"
                    className="h-28 w-24 rounded-2xl object-cover sm:h-32 sm:w-28"
                  />
                </Link>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      to={`/product/${product.id}`}
                      className="font-display text-[15px] font-semibold leading-snug text-ink transition-colors hover:text-brand-text sm:text-base"
                    >
                      {product.name}
                    </Link>
                    <button
                      type="button"
                      aria-label="Remove item"
                      onClick={() => setQuantity(product.id, 0)}
                      className="shrink-0 rounded-full p-1.5 text-faint transition-colors hover:bg-red-500/10 hover:text-red-600"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <p className="mt-1 text-sm text-muted">
                    {currency(product.discountPrice)} each
                  </p>

                  <div className="mt-auto flex items-center justify-between pt-3">
                    <div className="flex items-center rounded-full border border-line">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={qty <= 1}
                        onClick={() => setQuantity(product.id, qty - 1)}
                        className="h-9 w-9 text-sm transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="w-8 text-center text-sm font-semibold">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={qty >= MAX_QUANTITY}
                        onClick={() => setQuantity(product.id, qty + 1)}
                        className="h-9 w-9 text-sm transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                    <span className="font-display text-lg font-bold text-ink">
                      {currency(product.discountPrice * qty)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <Link
            to="/shop"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
          >
            ← Continue shopping
          </Link>
        </div>

        <aside className="rounded-3xl border border-line bg-surface p-6 lg:sticky lg:top-28">
          <h2 className="font-display text-lg font-semibold">Order summary</h2>

          <form onSubmit={handleApply} className="mt-5">
            <label
              htmlFor="coupon"
              className="text-[11px] font-semibold uppercase tracking-wide text-muted"
            >
              Coupon code
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="coupon"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="SHOPPER10"
                className={`h-11 w-full rounded-full border border-line px-4 text-sm outline-none transition-colors ${FIELD_FOCUS_RING}`}
              />
              <Button type="submit" variant="outline" className="shrink-0">
                Apply
              </Button>
            </div>
            {message ? (
              <p
                className={`mt-2 flex items-center gap-1.5 text-xs font-medium ${
                  message.ok ? "text-emerald-600" : "text-red-600"
                }`}
              >
                {message.ok ? <Check size={13} /> : null}
                {message.message}
              </p>
            ) : null}
            {coupon ? (
              <button
                type="button"
                onClick={removeCoupon}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-text"
              >
                <Tag size={12} /> {coupon} applied — remove
              </button>
            ) : null}
          </form>

          <dl className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-semibold text-ink">{currency(subtotal)}</dd>
            </div>
            {discount > 0 ? (
              <div className="flex justify-between">
                <dt className="text-muted">Discount</dt>
                <dd className="font-semibold text-emerald-600">
                  − {currency(discount)}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt className="text-muted">Shipping</dt>
              <dd className="font-semibold text-ink">
                {shipping === 0 ? (
                  <span className="text-emerald-600">Free</span>
                ) : (
                  currency(shipping)
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-3">
              <dt className="font-display text-base font-semibold">Total</dt>
              <dd className="font-display text-2xl font-bold text-ink">
                {currency(total)}
              </dd>
            </div>
          </dl>

          {shipping > 0 ? (
            <p className="mt-4 flex items-start gap-2 rounded-2xl bg-mist p-3 text-xs text-muted">
              <Truck size={14} className="mt-0.5 shrink-0 text-brand-text" />
              Add {currency(Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal))} more for free shipping
            </p>
          ) : null}

          <Link to="/checkout" className="mt-5 block">
            <Button className="w-full" size="lg">
              Proceed to checkout
              <ArrowRight size={16} />
            </Button>
          </Link>
          <p className="mt-3 text-center text-[11px] text-faint">
            Secure checkout · UPI, cards, netbanking & COD
          </p>
        </aside>
      </div>
    </Container>
  );
};
