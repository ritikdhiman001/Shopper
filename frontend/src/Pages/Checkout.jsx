import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Banknote,
  Check,
  CreditCard,
  MapPin,
  ShoppingBag,
  Smartphone,
  Truck,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useShop } from "../Context/ShopState";
import { currency, paymentMethodLabel } from "../lib/format";
import { Button, Container } from "../Components/UI/Primitives";
import { optimizeImage } from "../lib/image";
import { createPayment } from "../lib/api";

const STEPS = ["Delivery", "Payment", "Review"];

const PAYMENTS = [
  { id: "upi", label: "UPI", Icon: Smartphone, hint: "GPay, PhonePe, Paytm" },
  { id: "card", label: "Card", Icon: CreditCard, hint: "Visa, Mastercard" },
  { id: "cod", label: "Cash on delivery", Icon: Banknote, hint: "Pay on arrival" },
];

const EMPTY_FORM = {
  fullName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  zip: "",
};

export const Checkout = () => {
  const navigate = useNavigate();
  const {
    cartDetails,
    subtotal,
    shipping,
    discount,
    total,
    coupon,
    placeOrder,
    user,
  } = useShop();

  const [step, setStep] = useState(0);
  const [payment, setPayment] = useState("upi");
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [placing, setPlacing] = useState(false);

  // Prefill the delivery form for signed in shoppers.
  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      fullName: prev.fullName || user.name || "",
      email: prev.email || user.email || "",
    }));
  }, [user]);

  const set = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const validateDelivery = () => {
    const next = {};
    if (!form.fullName.trim()) next.fullName = "Name is required";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) next.email = "Enter a valid email";
    if (!/^\d{10}$/.test(form.phone.replace(/\s/g, "")))
      next.phone = "Enter a 10-digit phone";
    if (!form.address.trim()) next.address = "Address is required";
    if (!form.city.trim()) next.city = "City is required";
    if (!/^\d{4,6}$/.test(form.zip.trim())) next.zip = "Enter a valid PIN code";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const goNext = () => {
    if (step === 0 && !validateDelivery()) return;
    setStep((s) => Math.min(2, s + 1));
  };

  const handlePlaceOrder = async () => {
    setPlacing(true);
    try {
      const order = placeOrder({
        customer: { ...form },
        payment,
        paymentLabel: paymentMethodLabel(payment),
        address: `${form.address}, ${form.city}, ${form.state} ${form.zip}`,
      });

      // Record the payment server side (best effort — never blocks the order).
      try {
        await createPayment({
          orderId: order.id,
          amount: order.total,
          method: order.payment,
          email: form.email,
          items: order.items.map((item) => ({
            id: item.id,
            name: item.name,
            price: item.price,
            qty: item.qty,
          })),
        });
      } catch {
        /* payment recording is non-critical for the checkout flow */
      }

      toast.success("Order placed successfully");
      navigate(`/orders?placed=${order.id}`);
    } finally {
      setPlacing(false);
    }
  };

  if (cartDetails.length === 0) {
    return (
      <Container className="py-24 text-center">
        <h1 className="font-display text-2xl font-semibold">
          Nothing to check out
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          Add a few products to your bag first.
        </p>
        <Link to="/shop" className="mt-5 inline-block">
          <Button>Browse products</Button>
        </Link>
      </Container>
    );
  }

  const field =
    "h-12 w-full rounded-2xl border border-line px-4 text-sm outline-none transition-colors focus:border-ink bg-white";

  return (
    <Container className="py-10 sm:py-14">
      <Link
        to="/cart"
        className="inline-flex items-center gap-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
      >
        <ArrowLeft size={16} /> Back to bag
      </Link>

      <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Checkout
      </h1>

      <div className="mt-8 flex items-center gap-2 sm:gap-4">
        {STEPS.map((label, i) => (
          <div key={label} className="flex flex-1 items-center gap-2 sm:gap-3">
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold transition-all duration-300 ${
                i < step
                  ? "bg-emerald-500 text-white"
                  : i === step
                    ? "bg-ink text-white scale-110"
                    : "bg-mist text-neutral-400"
              }`}
            >
              {i < step ? <Check size={14} /> : i + 1}
            </span>
            <span
              className={`text-xs font-semibold uppercase tracking-wide sm:text-sm ${
                i <= step ? "text-ink" : "text-neutral-400"
              }`}
            >
              {label}
            </span>
            {i < STEPS.length - 1 ? (
              <span className="h-px flex-1 bg-line" />
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
          {step === 0 ? (
            <div className="animate-rise">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <MapPin size={18} className="text-brand" /> Delivery address
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <input
                    className={field}
                    placeholder="Full name"
                    value={form.fullName}
                    onChange={set("fullName")}
                  />
                  {errors.fullName ? (
                    <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    className={field}
                    placeholder="Email"
                    type="email"
                    value={form.email}
                    onChange={set("email")}
                  />
                  {errors.email ? (
                    <p className="mt-1 text-xs text-red-600">{errors.email}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    className={field}
                    placeholder="Phone number"
                    inputMode="numeric"
                    value={form.phone}
                    onChange={set("phone")}
                  />
                  {errors.phone ? (
                    <p className="mt-1 text-xs text-red-600">{errors.phone}</p>
                  ) : null}
                </div>
                <div className="sm:col-span-2">
                  <input
                    className={field}
                    placeholder="Address"
                    value={form.address}
                    onChange={set("address")}
                  />
                  {errors.address ? (
                    <p className="mt-1 text-xs text-red-600">{errors.address}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    className={field}
                    placeholder="City"
                    value={form.city}
                    onChange={set("city")}
                  />
                  {errors.city ? (
                    <p className="mt-1 text-xs text-red-600">{errors.city}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    className={field}
                    placeholder="State"
                    value={form.state}
                    onChange={set("state")}
                  />
                </div>
                <div>
                  <input
                    className={field}
                    placeholder="PIN code"
                    inputMode="numeric"
                    value={form.zip}
                    onChange={set("zip")}
                  />
                  {errors.zip ? (
                    <p className="mt-1 text-xs text-red-600">{errors.zip}</p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="animate-rise">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <CreditCard size={18} className="text-brand" /> Payment method
              </h2>
              <div className="mt-5 flex flex-col gap-3">
                {PAYMENTS.map(({ id, label, Icon, hint }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPayment(id)}
                    className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-all duration-200 ${
                      payment === id
                        ? "border-ink bg-mist"
                        : "border-line hover:border-ink/40"
                    }`}
                  >
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-white">
                      <Icon size={18} />
                    </span>
                    <span className="flex-1">
                      <span className="block text-sm font-semibold">{label}</span>
                      <span className="block text-xs text-neutral-500">
                        {hint}
                      </span>
                    </span>
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full border-2 transition-colors ${
                        payment === id
                          ? "border-brand bg-brand text-white"
                          : "border-line"
                      }`}
                    >
                      {payment === id ? <Check size={12} /> : null}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="animate-rise">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <ShoppingBag size={18} className="text-brand" /> Review order
              </h2>

              <div className="mt-5 rounded-2xl border border-line p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  Delivering to
                </p>
                <p className="mt-1 text-sm text-ink">
                  {form.fullName} · {form.phone}
                </p>
                <p className="text-sm text-neutral-500">
                  {form.address}, {form.city}, {form.state} {form.zip}
                </p>
              </div>

              <div className="mt-4 divide-y divide-line rounded-2xl border border-line">
                {cartDetails.map(({ product, qty }) => (
                  <div key={product.id} className="flex items-center gap-3 p-3">
                    <img
                      src={optimizeImage(product.image, 120)}
                      alt={product.name}
                      loading="lazy"
                      className="h-14 w-12 rounded-xl object-cover"
                    />
                    <span className="flex-1 truncate text-sm font-medium">
                      {product.name}
                    </span>
                    <span className="text-sm text-neutral-500">×{qty}</span>
                    <span className="font-display text-sm font-bold">
                      {currency(product.discountPrice * qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-mist p-4 text-sm">
                <Truck size={16} className="text-brand" />
                <span className="text-neutral-600">
                  Delivering in 2–4 business days ·{" "}
                  <span className="font-semibold text-ink">
                    {PAYMENTS.find((p) => p.id === payment)?.label}
                  </span>
                </span>
              </div>
            </div>
          ) : null}

          <div className="mt-8 flex items-center justify-between gap-3">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft size={15} /> Back
              </Button>
            ) : (
              <span />
            )}
            {step < 2 ? (
              <Button onClick={goNext}>Continue</Button>
            ) : (
              <Button
                variant="brand"
                size="lg"
                onClick={handlePlaceOrder}
                disabled={placing}
              >
                {placing ? "Placing order…" : `Place order · ${currency(total)}`}
              </Button>
            )}
          </div>
        </div>

        <aside className="rounded-3xl border border-line bg-white p-6 lg:sticky lg:top-28">
          <h2 className="font-display text-lg font-semibold">Summary</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-neutral-500">Subtotal</dt>
              <dd className="font-semibold">{currency(subtotal)}</dd>
            </div>
            {discount > 0 ? (
              <div className="flex justify-between">
                <dt className="text-neutral-500">
                  Discount {coupon ? `(${coupon})` : ""}
                </dt>
                <dd className="font-semibold text-emerald-600">
                  − {currency(discount)}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt className="text-neutral-500">Shipping</dt>
              <dd className="font-semibold">
                {shipping === 0 ? (
                  <span className="text-emerald-600">Free</span>
                ) : (
                  currency(shipping)
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-3">
              <dt className="font-display text-base font-semibold">Total</dt>
              <dd className="font-display text-2xl font-bold">
                {currency(total)}
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </Container>
  );
};
