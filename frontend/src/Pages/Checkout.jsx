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
import {
  buildOrderId,
  currency,
  paymentMethodLabel,
} from "../lib/format";
import { Button, Container, Spinner } from "../Components/UI/Primitives";
import PhoneInput from "../Components/UI/PhoneInput";
import CountrySelect from "../Components/UI/CountrySelect";
import { optimizeImage } from "../lib/image";
import {
  validateName,
  validateEmail,
  validatePhoneE164,
  validateAddress,
  validateRegion,
  validatePostal,
} from "../lib/validation";
import { findCountry, DEFAULT_COUNTRY } from "../lib/countries";
import {
  createPayment,
  createRazorpayOrder,
  getRazorpayConfig,
  verifyRazorpayPayment,
} from "../lib/api";
import {
  buildAttemptKey,
  loadRazorpay,
  openRazorpayCheckout,
} from "../lib/razorpay";
import { usePageMeta } from "../hooks/usePageMeta";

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
  country: DEFAULT_COUNTRY,
};

export const Checkout = () => {
  usePageMeta({
    title: "Secure checkout",
    description:
      "Complete your Shopper order with secure UPI, card, netbanking or cash on delivery.",
  });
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
  // One order id for the whole checkout session. A second attempt at paying
  // reuses it, so the server keeps one payment row and adds one attempt to
  // it, instead of leaving an abandoned payment behind for every try.
  const [orderId] = useState(() => buildOrderId());
  // Whether online payment is available on the server. Cash on delivery
  // always works, so it stays offered even when Razorpay is not configured.
  const [onlineReady, setOnlineReady] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getRazorpayConfig()
      .then((res) => {
        if (cancelled) return;
        const configured = res?.data?.configured;
        if (configured === false) {
          setOnlineReady(false);
          setPayment((current) => (current === "cod" ? current : "cod"));
        }
      })
      .catch(() => {
        // If the config call fails the server may still be fine, so COD stays
        // available and the online option is only disabled on a clear answer.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Prefill the delivery form for signed in shoppers. Cleared on sign out so
  // a stale name/email never lingers in the form.
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      fullName: user ? prev.fullName || user.name || "" : "",
      email: user ? prev.email || user.email || "" : "",
    }));
  }, [user]);

  const set = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const validateDelivery = () => {
    const next = {};
    const nameError = validateName(form.fullName, { label: "Full name" });
    if (nameError) next.fullName = nameError;
    const emailError = validateEmail(form.email);
    if (emailError) next.email = emailError;
    const phoneError = validatePhoneE164(form.phone);
    if (phoneError) next.phone = phoneError;
    const addressError = validateAddress(form.address);
    if (addressError) next.address = addressError;
    const cityError = validateRegion(form.city, "City");
    if (cityError) next.city = cityError;
    const postalError = validatePostal(form.zip, form.country);
    if (postalError) next.zip = postalError;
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
      // The server recomputes every price from the database, so only the
      // product ids and quantities are sent. Amounts, names and totals sent
      // from the browser are ignored by the API.
      const requestedItems = cartDetails.map(({ product, qty }) => ({
        id: product.id,
        qty,
      }));

      const deliveryDetails = {
        name: form.fullName,
        phone: form.phone,
        address: form.address,
        city: form.city,
        state: form.state,
        zip: form.zip,
        country: form.country,
      };

      if (payment === "cod") {
        await placeCodOrder({
          orderId,
          requestedItems,
          deliveryDetails,
        });
        return;
      }

      await placeOnlineOrder({
        orderId,
        requestedItems,
        deliveryDetails,
      });
    } catch (err) {
      // A dismissed or failed Checkout is a normal outcome — the message
      // explains what happened and the bag is left untouched.
      toast.error(
        err?.message || "Something went wrong while placing your order.",
      );
    } finally {
      setPlacing(false);
    }
  };

  /**
   * Records a cash-on-delivery order and lists it locally.
   *
   * COD is not a settled payment, so the server records it as PENDING and
   * the order is shown as recorded rather than paid.
   */
  const placeCodOrder = async ({
    orderId,
    requestedItems,
    deliveryDetails,
  }) => {
    let paymentResult = null;

    try {
      paymentResult = await createPayment({
        orderId,
        method: "cod",
        email: form.email,
        coupon,
        items: requestedItems,
        delivery: deliveryDetails,
      });
    } catch (err) {
      // A rejected request (validation, rate limit) means the order was
      // never accepted — keep the bag intact and tell the user why.
      if (err.status === 400 || err.status === 429) {
        toast.error(err.message || "We could not accept this order.");
        return;
      }
      // A server/network failure is different: the order still stands and
      // staff can reconcile it later, so it is recorded as unconfirmed.
      toast.error(
        err.message ||
          "Order placed, but the payment could not be recorded. Our team will follow up.",
      );
    }

    // Prefer the persistent order the server created, so the receipt shows the
    // authoritative order number and the account history links to it.
    const serverOrder = paymentResult?.data?.order;
    const order = placeOrder({
      id: serverOrder?.id || orderId,
      orderNumber: serverOrder?.orderNumber,
      customer: { ...form },
      payment: "cod",
      paymentLabel: paymentMethodLabel("cod"),
      paymentStatus: paymentResult ? "RECORDED" : "UNRECORDED",
      address: `${form.address}, ${form.city}, ${form.state} ${form.zip}, ${findCountry(form.country)?.name || "India"}`,
      // Store the server-calculated total so the receipt matches what was
      // actually charged.
      total:
        paymentResult?.data?.total != null ? paymentResult.data.total : total,
    });

    if (paymentResult) toast.success("Order placed successfully");

    navigate(`/orders?placed=${order.id}`);
  };

  /**
   * Pays through Razorpay Checkout and lists the order only once the
   * server has verified the payment.
   *
   * The local order is created after the backend confirms the payment, so a
   * failed or dismissed Checkout never produces an order.
   */
  const placeOnlineOrder = async ({
    orderId,
    requestedItems,
    deliveryDetails,
  }) => {
    // Each attempt gets its own key. The server treats it as the idempotency
    // key for one attempt, so a retry reuses the same provider order while
    // a genuinely new attempt gets a new one.
    const attemptKey = buildAttemptKey();

    const created = await createRazorpayOrder({
      orderId,
      attemptKey,
      method: payment,
      email: form.email,
      coupon,
      items: requestedItems,
      delivery: deliveryDetails,
    });

    const razorpayOrderId = created?.data?.razorpayOrderId;
    const keyId = created?.data?.keyId;
    if (!razorpayOrderId || !keyId) {
      throw new Error("The payment could not be started.");
    }

    await loadRazorpay();

    await openRazorpayCheckout({
      keyId,
      razorpayOrderId,
      amount: created.data.amount,
      name: "Shopper",
      description: `Order ${orderId}`,
      prefill: {
        name: form.fullName,
        email: form.email,
        contact: form.phone.replace(/\s/g, ""),
      },
      handler: async (response) => {
        // The backend checks the Checkout signature and then asks Razorpay
        // what really happened. Only its answer decides the outcome.
        const verified = await verifyRazorpayPayment({
          orderId,
          razorpayOrderId,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        });

        if (!verified?.success) {
          throw new Error(
            verified?.message || "The payment could not be verified.",
          );
        }

        // The server may report the payment as authorised but not captured
        // yet — the webhook settles it a moment later.
        const settled = verified?.data?.status === "PAID";
        const serverOrder = verified?.data?.order;

        const order = placeOrder({
          id: serverOrder?.id || orderId,
          orderNumber: serverOrder?.orderNumber,
          customer: { ...form },
          payment,
          paymentLabel: paymentMethodLabel(payment),
          paymentStatus: settled ? "PAID" : "PENDING",
          address: `${form.address}, ${form.city}, ${form.state} ${form.zip}, ${findCountry(form.country)?.name || "India"}`,
          total:
            verified?.data?.total != null ? verified.data.total : total,
        });

        toast.success(
          settled
            ? "Payment successful. Order placed!"
            : "Payment authorised. Order placed!",
        );
        navigate(`/orders?placed=${order.id}`);
      },
    });
  };

  if (cartDetails.length === 0) {
    return (
      <Container className="py-24 text-center">
        <h1 className="font-display text-2xl font-semibold">
          Nothing to check out
        </h1>
        <p className="mt-2 text-sm text-muted">
          Add a few products to your bag first.
        </p>
        <Link to="/shop" className="mt-5 inline-block">
          <Button>Browse products</Button>
        </Link>
      </Container>
    );
  }

  const field =
    "h-12 w-full rounded-2xl border border-line px-4 text-sm outline-none transition-colors focus:border-ink bg-surface focus-visible:ring-2 focus-visible:ring-brand/25";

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

      <ol className="mt-8 flex items-center gap-1.5 sm:gap-4">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3"
          >
            <span
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold transition-all duration-300 sm:h-8 sm:w-8 sm:text-xs ${
                i < step
                  ? "bg-emerald-500 text-white"
                  : i === step
                    ? "bg-ink text-on-ink scale-110"
                    : "bg-mist text-faint"
              }`}
            >
              {i < step ? <Check size={13} /> : i + 1}
            </span>
            <span
              className={`truncate text-[11px] font-semibold uppercase tracking-wide sm:text-sm ${
                i <= step ? "text-ink" : "text-faint"
              }`}
            >
              {label}
            </span>
            {i < STEPS.length - 1 ? (
              <span className="h-px min-w-2 flex-1 bg-line" />
            ) : null}
          </li>
        ))}
      </ol>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
          {step === 0 ? (
            <div className="animate-rise">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <MapPin size={18} className="text-brand-text" /> Delivery address
              </h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="co-name" className="sr-only">
                    Full name
                  </label>
                  <input
                    id="co-name"
                    className={field}
                    placeholder="Full name"
                    autoComplete="name"
                    value={form.fullName}
                    onChange={set("fullName")}
                  />
                  {errors.fullName ? (
                    <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>
                  ) : null}
                </div>
                <div>
                  <label htmlFor="co-email" className="sr-only">
                    Email
                  </label>
                  <input
                    id="co-email"
                    className={field}
                    placeholder="Email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={set("email")}
                  />
                  {errors.email ? (
                    <p className="mt-1 text-xs text-red-600">{errors.email}</p>
                  ) : null}
                </div>
                <div>
                  <PhoneInput
                    id="co-phone"
                    label="Phone number"
                    value={form.phone}
                    onChange={(next) => {
                      setForm((prev) => ({ ...prev, phone: next }));
                      setErrors((prev) => ({ ...prev, phone: "" }));
                    }}
                    error={errors.phone}
                    required
                    autoComplete="tel"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="co-address" className="sr-only">
                    Address
                  </label>
                  <input
                    id="co-address"
                    className={field}
                    placeholder="Address"
                    autoComplete="street-address"
                    value={form.address}
                    onChange={set("address")}
                  />
                  {errors.address ? (
                    <p className="mt-1 text-xs text-red-600">{errors.address}</p>
                  ) : null}
                </div>
                <div>
                  <label htmlFor="co-city" className="sr-only">
                    City
                  </label>
                  <input
                    id="co-city"
                    className={field}
                    placeholder="City"
                    autoComplete="address-level2"
                    value={form.city}
                    onChange={set("city")}
                  />
                  {errors.city ? (
                    <p className="mt-1 text-xs text-red-600">{errors.city}</p>
                  ) : null}
                </div>
                <div>
                  <label htmlFor="co-state" className="sr-only">
                    State
                  </label>
                  <input
                    id="co-state"
                    className={field}
                    placeholder="State"
                    autoComplete="address-level1"
                    value={form.state}
                    onChange={set("state")}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">
                    Country
                  </label>
                  <CountrySelect
                    id="co-country"
                    value={form.country}
                    onChange={(code) => {
                      setForm((prev) => ({ ...prev, country: code }));
                      setErrors((prev) => ({ ...prev, zip: "" }));
                    }}
                    ariaLabel="Delivery country"
                  />
                </div>
                <div>
                  <label htmlFor="co-zip" className="sr-only">
                    Postal code
                  </label>
                  <input
                    id="co-zip"
                    className={field}
                    placeholder="Postal code"
                    autoComplete="postal-code"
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
                <CreditCard size={18} className="text-brand-text" /> Payment method
              </h2>
              <div
                className="mt-5 flex flex-col gap-3"
                role="radiogroup"
                aria-label="Payment method"
              >
                {PAYMENTS.map(({ id, label, Icon, hint }) => {
                  const unavailable = id !== "cod" && !onlineReady;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={payment === id}
                      disabled={unavailable}
                      onClick={() => setPayment(id)}
                      className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-all duration-200 ${
                        unavailable
                          ? "cursor-not-allowed border-line opacity-50"
                          : payment === id
                            ? "border-ink bg-mist"
                            : "border-line hover:border-ink/40"
                      }`}
                    >
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-surface">
                        <Icon size={18} />
                      </span>
                      <span className="flex-1">
                        <span className="block text-sm font-semibold">{label}</span>
                        <span className="block text-xs text-muted">
                          {unavailable
                            ? "Temporarily unavailable"
                            : hint}
                        </span>
                      </span>
                      <span
                        className={`grid h-5 w-5 place-items-center rounded-full border-2 transition-colors ${
                          payment === id
                            ? "border-brand-solid bg-brand-solid text-white"
                            : "border-line"
                        }`}
                      >
                        {payment === id ? <Check size={12} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="animate-rise">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <ShoppingBag size={18} className="text-brand-text" /> Review order
              </h2>

              <div className="mt-5 rounded-2xl border border-line p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Delivering to
                </p>
                <p className="mt-1 text-sm text-ink">
                  {form.fullName} · {form.phone}
                </p>
                <p className="text-sm text-muted">
                  {form.address}, {form.city}, {form.state} {form.zip},{" "}
                  {findCountry(form.country)?.name || "India"}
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
                    <span className="text-sm text-muted">×{qty}</span>
                    <span className="font-display text-sm font-bold">
                      {currency(product.discountPrice * qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-mist p-4 text-sm">
                <Truck size={16} className="text-brand-text" />
                <span className="text-muted">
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
                {placing ? (
                  <>
                    <Spinner className="h-4 w-4" /> Placing order…
                  </>
                ) : (
                  `Place order · ${currency(total)}`
                )}
              </Button>
            )}
          </div>
        </div>

        <aside className="rounded-3xl border border-line bg-surface p-6 lg:sticky lg:top-28">
          <h2 className="font-display text-lg font-semibold">Summary</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-semibold">{currency(subtotal)}</dd>
            </div>
            {discount > 0 ? (
              <div className="flex justify-between">
                <dt className="text-muted">
                  Discount {coupon ? `(${coupon})` : ""}
                </dt>
                <dd className="font-semibold text-emerald-600">
                  − {currency(discount)}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt className="text-muted">Shipping</dt>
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
