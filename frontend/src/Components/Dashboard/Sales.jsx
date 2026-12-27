import { FIELD_FOCUS_RING } from "../../lib/fieldStyles";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  CreditCard,
  Download,
  IndianRupee,
  LoaderCircle,
  Minus,
  Package,
  RefreshCw,
  ShoppingBag,
  Tag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { getAnalytics, handleAdminAuthFailure } from "../../lib/api";
import {
  CATEGORY_LABELS,
  currency,
  formatDate,
  paymentMethodLabel,
} from "../../lib/format";
import { Button, EmptyState } from "../UI/Primitives";
import Select from "../UI/Select";
import { usePageMeta } from "../../hooks/usePageMeta";
import { TrendChart } from "./charts";
import { providerLabel } from "../../lib/analytics";
import { downloadAnalyticsCsv } from "../../lib/analyticsCsv";
import PaymentsLedger from "./PaymentsLedger";
import DataTable, { StatusBadge } from "../UI/DataTable";

const PRESETS = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "12m", label: "12 months" },
  { id: "custom", label: "Custom" },
];

const INTERVALS = [
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
  { value: "year", label: "Yearly" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);
const dateOnly = (date) => date.toISOString().slice(0, 10);

const todayUTC = () => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
};

const presetQuery = (preset) => {
  const to = todayUTC();
  if (preset === "7d") {
    return { from: dateOnly(addDays(to, -6)), to: dateOnly(to), interval: "day" };
  }
  if (preset === "90d") {
    return {
      from: dateOnly(addDays(to, -89)),
      to: dateOnly(to),
      interval: "week",
    };
  }
  if (preset === "12m") {
    const from = new Date(
      Date.UTC(to.getUTCFullYear(), to.getUTCMonth() - 11, 1),
    );
    return { from: dateOnly(from), to: dateOnly(to), interval: "month" };
  }
  return { from: dateOnly(addDays(to, -29)), to: dateOnly(to), interval: "day" };
};

const GROWTH_TONE = {
  up: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  down: "bg-red-500/10 text-red-600 dark:text-red-400",
  flat: "bg-mist text-muted",
};

const GrowthBadge = ({ value }) => {
  if (value === null || value === undefined) {
    return (
      <span className="inline-flex items-center rounded-full bg-brand/10 px-1.5 py-0.5 text-[11px] font-semibold text-brand-text">
        New
      </span>
    );
  }
  const up = value > 0;
  const flat = value === 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const tone = flat ? GROWTH_TONE.flat : up ? GROWTH_TONE.up : GROWTH_TONE.down;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${tone}`}
    >
      <Icon size={12} />
      {Math.abs(value)}%
    </span>
  );
};

const KpiCard = ({ label, value, growth, hint, icon: Icon }) => (
  <div className="rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-ink/15">
    <div className="flex items-start justify-between gap-3">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">
        {label}
      </span>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mist text-ink">
        <Icon size={17} />
      </span>
    </div>
    <p className="mt-3 font-display text-2xl font-bold tracking-tight text-ink">
      {value}
    </p>
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
      {growth !== undefined ? <GrowthBadge value={growth} /> : null}
      {hint ? <span className="text-faint">{hint}</span> : null}
    </div>
  </div>
);

const providerIcon = (provider) => {
  const key = String(provider || "").toLowerCase();
  if (key === "razorpay") return CreditCard;
  if (key === "cod") return Banknote;
  return Wallet;
};

const Sales = () => {
  usePageMeta({ title: "Admin sales analytics", noindex: true });

  const [preset, setPreset] = useState("30d");
  const [query, setQuery] = useState(() => presetQuery("30d"));
  const [draft, setDraft] = useState(() => {
    const initial = presetQuery("30d");
    return { from: initial.from, to: initial.to };
  });
  const [rangeError, setRangeError] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAnalytics({
      from: query.from,
      to: query.to,
      interval: query.interval,
    })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (handleAdminAuthFailure(err)) return;
        if (active) {
          setError(err.message || "Sales analytics could not be loaded.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query.from, query.to, query.interval, reloadKey]);

  const choosePreset = (id) => {
    setPreset(id);
    setRangeError("");
    if (id === "custom") return;
    const next = presetQuery(id);
    setQuery(next);
    setDraft({ from: next.from, to: next.to });
  };

  const applyCustom = (event) => {
    event.preventDefault();
    if (!draft.from || !draft.to) {
      setRangeError("Choose both a start and end date.");
      return;
    }
    if (draft.from > draft.to) {
      setRangeError("The start date cannot be after the end date.");
      return;
    }
    setRangeError("");
    setQuery({ from: draft.from, to: draft.to, interval: query.interval });
  };

  const summary = data?.summary;
  const series = data?.series || [];
  const topProducts = data?.topProducts || [];
  const categories = data?.categories || [];
  const coupons = data?.coupons || [];
  const paymentRows = useMemo(() => data?.payments || [], [data]);
  const recent = data?.recent || [];

  const providerTotals = useMemo(() => {
    const map = new Map();
    paymentRows.forEach((row) => {
      const key = row.provider || "unknown";
      const current = map.get(key) || {
        provider: key,
        orders: 0,
        revenue: 0,
      };
      current.orders += row.orders;
      current.revenue += row.revenue;
      map.set(key, current);
    });
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }, [paymentRows]);

  const providerMax = Math.max(
    ...providerTotals.map((row) => row.revenue),
    1,
  );
  const productMax = Math.max(
    ...topProducts.map((row) => row.revenue),
    1,
  );

  const noSales = !loading && !error && summary && summary.orders === 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Finance
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Sales analytics
          </h1>
          <p className="mt-1 text-sm text-muted">
            Revenue, orders and customer demand from real payments.
            {loading && data ? " Updating…" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink active:scale-95"
          >
            <RefreshCw size={15} /> Refresh
          </button>
          <Button
            size="sm"
            onClick={() => downloadAnalyticsCsv(data, query)}
            disabled={!data || loading}
          >
            <Download size={15} /> Export CSV
          </Button>
        </div>
      </div>

      {/* Date range controls */}
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
              <CalendarDays size={13} /> Date range
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => choosePreset(option.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    preset === option.id
                      ? "bg-ink text-on-ink"
                      : "border border-line bg-surface text-ink hover:border-ink"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <form
              onSubmit={applyCustom}
              className="flex flex-wrap items-end gap-2"
            >
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-faint">
                  From
                </span>
                <input
                  type="date"
                  value={draft.from}
                  max={draft.to || undefined}
                  onChange={(e) => {
                    setPreset("custom");
                    setDraft((prev) => ({ ...prev, from: e.target.value }));
                  }}
                  className={`h-10 rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none ${FIELD_FOCUS_RING}`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-faint">
                  To
                </span>
                <input
                  type="date"
                  value={draft.to}
                  min={draft.from || undefined}
                  onChange={(e) => {
                    setPreset("custom");
                    setDraft((prev) => ({ ...prev, to: e.target.value }));
                  }}
                  className={`h-10 rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none ${FIELD_FOCUS_RING}`}
                />
              </label>
              <Button type="submit" size="sm" variant="subtle">
                Apply
              </Button>
            </form>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-faint">
                Group by
              </span>
              <Select
                value={query.interval}
                onChange={(next) =>
                  setQuery((prev) => ({ ...prev, interval: next }))
                }
                options={INTERVALS}
                ariaLabel="Group analytics by"
                className="w-fit"
                height="h-10"
                buttonClassName="font-medium"
              />
            </label>
          </div>
        </div>

        {rangeError ? (
          <p className="mt-3 text-xs font-medium text-red-600">{rangeError}</p>
        ) : null}

        {data?.previousRange ? (
          <p className="mt-3 text-xs text-faint">
            Current period {data.range.from} – {data.range.to} · comparing with{" "}
            {data.previousRange.from} – {data.previousRange.to}
          </p>
        ) : null}
      </div>

      {loading && !data ? (
        <div className="flex min-h-60 items-center justify-center text-muted">
          <LoaderCircle className="h-8 w-8 animate-spin" />
          <span className="sr-only">Loading analytics</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6">
          <p className="font-semibold text-red-600 dark:text-red-400">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink"
          >
            <RefreshCw size={15} /> Try again
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Total revenue"
              value={currency(summary.revenue)}
              growth={summary.growth.revenue}
              hint="vs previous period"
              icon={IndianRupee}
            />
            <KpiCard
              label="Orders"
              value={summary.orders.toLocaleString("en-IN")}
              growth={summary.growth.orders}
              hint="vs previous period"
              icon={ShoppingBag}
            />
            <KpiCard
              label="Average order value"
              value={currency(summary.aov)}
              growth={summary.growth.aov}
              hint="vs previous period"
              icon={TrendingUp}
            />
            <KpiCard
              label="Discounts given"
              value={currency(summary.discount)}
              hint={`${summary.unitsSold} units sold`}
              icon={Tag}
            />
          </div>

          {noSales ? (
            <EmptyState
              icon={<Package size={28} className="text-faint" />}
              title="No sales in this period"
              description="No completed orders were recorded for the selected dates. Try a wider range."
              action={
                <Button variant="outline" onClick={() => choosePreset("90d")}>
                  View last 90 days
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <section className="rounded-2xl border border-line bg-surface p-5">
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-semibold text-ink">
                      Revenue trend
                    </h2>
                    <span className="text-xs font-semibold text-muted">
                      {currency(summary.revenue)}
                    </span>
                  </div>
                  <p className="mb-3 text-xs text-muted">
                    {summary.orders} order
                    {summary.orders === 1 ? "" : "s"} in this period
                  </p>
                  <TrendChart
                    data={series}
                    valueKey="revenue"
                    interval={query.interval}
                    variant="area"
                    label="Revenue"
                  />
                </section>

                <section className="rounded-2xl border border-line bg-surface p-5">
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-semibold text-ink">
                      Orders trend
                    </h2>
                    <span className="text-xs font-semibold text-muted">
                      {summary.orders} total
                    </span>
                  </div>
                  <p className="mb-3 text-xs text-muted">
                    Completed orders grouped by {query.interval}
                  </p>
                  <TrendChart
                    data={series}
                    valueKey="orders"
                    interval={query.interval}
                    variant="bars"
                    label="Orders"
                    formatValue={(value) => `${Number(value) || 0} orders`}
                    formatAxis={(value) => String(Math.round(value))}
                  />
                </section>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <section className="rounded-2xl border border-line bg-surface p-5">
                  <h2 className="font-display text-lg font-semibold text-ink">
                    Top-selling products
                  </h2>
                  <p className="mb-4 text-xs text-muted">
                    Ranked by revenue in this period
                  </p>
                  {topProducts.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted">
                      No product sales in this period.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {topProducts.map((product, index) => (
                        <li key={`${product.id || "unknown"}-${index}`}>
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0 truncate text-sm font-medium text-ink">
                              <span className="mr-1.5 text-faint">
                                {index + 1}.
                              </span>
                              {product.name}
                            </span>
                            <span className="shrink-0 text-sm font-semibold text-ink">
                              {currency(product.revenue)}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist">
                              <span
                                className="block h-full rounded-full bg-brand"
                                style={{
                                  width: `${Math.max(
                                    4,
                                    (product.revenue / productMax) * 100,
                                  )}%`,
                                }}
                              />
                            </div>
                            <span className="w-16 shrink-0 text-right text-[11px] text-faint">
                              {product.units} sold
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-2xl border border-line bg-surface p-5">
                  <h2 className="font-display text-lg font-semibold text-ink">
                    Category performance
                  </h2>
                  <p className="mb-4 text-xs text-muted">
                    Share of revenue from product sales
                  </p>
                  {categories.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted">
                      No category sales in this period.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-4">
                      {categories.map((category) => (
                        <li key={category.category}>
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-sm font-medium text-ink">
                              {CATEGORY_LABELS[category.category] ||
                                (category.category === "UNKNOWN"
                                  ? "Uncategorised"
                                  : category.category)}
                            </span>
                            <span className="text-sm font-semibold text-ink">
                              {currency(category.revenue)}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-mist">
                              <span
                                className="block h-full rounded-full bg-brand"
                                style={{ width: `${category.share}%` }}
                              />
                            </div>
                            <span className="w-12 shrink-0 text-right text-[11px] text-faint">
                              {category.share}%
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-faint">
                            {category.units} unit
                            {category.units === 1 ? "" : "s"} sold
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <DataTable
                  tableLabel="Coupons and discounts"
                  rows={coupons}
                  rowKey={(coupon) => coupon.code}
                  minHeightClass=""
                  empty={{
                    title: "No orders in this period.",
                  }}
                  header={
                    <div className="border-b border-line px-5 py-4">
                      <h2 className="font-display text-lg font-semibold text-ink">
                        Coupons &amp; discounts
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">
                        {currency(data.discounts.couponSavings)} saved across{" "}
                        {data.discounts.couponOrders} coupon order
                        {data.discounts.couponOrders === 1 ? "" : "s"}
                      </p>
                    </div>
                  }
                  columns={[
                    {
                      key: "code",
                      header: "Coupon",
                      render: (coupon) => (
                        <span
                          className={
                            coupon.code === "No coupon"
                              ? "text-muted"
                              : "font-mono text-xs font-semibold text-ink"
                          }
                        >
                          {coupon.code}
                        </span>
                      ),
                    },
                    {
                      key: "uses",
                      header: "Orders",
                      align: "right",
                      render: (coupon) => (
                        <span className="text-muted">{coupon.uses}</span>
                      ),
                    },
                    {
                      key: "discount",
                      header: "Discount",
                      align: "right",
                      render: (coupon) => (
                        <span className="whitespace-nowrap text-muted">
                          {currency(coupon.discount)}
                        </span>
                      ),
                    },
                    {
                      key: "revenue",
                      header: "Revenue",
                      align: "right",
                      render: (coupon) => (
                        <span className="whitespace-nowrap font-semibold text-ink">
                          {currency(coupon.revenue)}
                        </span>
                      ),
                    },
                  ]}
                  renderMobileItem={(coupon) => (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span
                          className={
                            coupon.code === "No coupon"
                              ? "text-sm text-muted"
                              : "font-mono text-xs font-semibold text-ink"
                          }
                        >
                          {coupon.code}
                        </span>
                        <p className="mt-1 text-xs text-muted">
                          {coupon.uses} order{coupon.uses === 1 ? "" : "s"} ·{" "}
                          {currency(coupon.discount)} discount
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold text-ink">
                        {currency(coupon.revenue)}
                      </span>
                    </div>
                  )}
                />
                <section className="rounded-2xl border border-line bg-surface p-5">
                  <h2 className="font-display text-lg font-semibold text-ink">
                    Payment breakdown
                  </h2>
                  <p className="mb-4 text-xs text-muted">
                    How customers settled their orders
                  </p>

                  {providerTotals.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted">
                      No payments in this period.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {providerTotals.map((row) => {
                          const Icon = providerIcon(row.provider);
                          return (
                            <div
                              key={row.provider}
                              className="rounded-xl border border-line bg-mist/40 p-3"
                            >
                              <div className="flex items-center gap-2">
                                <span className="grid h-8 w-8 place-items-center rounded-lg bg-surface text-ink">
                                  <Icon size={15} />
                                </span>
                                <span className="text-sm font-semibold text-ink">
                                  {providerLabel(row.provider)}
                                </span>
                              </div>
                              <p className="mt-2 font-display text-lg font-bold text-ink">
                                {currency(row.revenue)}
                              </p>
                              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                                <span
                                  className="block h-full rounded-full bg-brand"
                                  style={{
                                    width: `${Math.max(
                                      3,
                                      (row.revenue / providerMax) * 100,
                                    )}%`,
                                  }}
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-faint">
                                {row.orders} order
                                {row.orders === 1 ? "" : "s"}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4 flex flex-col gap-2">
                        {paymentRows.map((row) => (
                          <div
                            key={`${row.provider}-${row.method}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2 text-sm"
                          >
                            <span className="min-w-0 truncate text-muted">
                              {providerLabel(row.provider)} ·{" "}
                              {paymentMethodLabel(row.method)}
                            </span>
                            <span className="shrink-0 font-semibold text-ink">
                              {currency(row.revenue)}
                              <span className="ml-2 text-[11px] font-normal text-faint">
                                {row.orders}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              </div>

              <DataTable
                tableLabel="Recent sales"
                rows={recent}
                rowKey={(sale) => sale.id}
                minHeightClass=""
                empty={{
                  title: "No sales in this period.",
                }}
                header={
                  <div className="border-b border-line px-5 py-4">
                    <h2 className="font-display text-lg font-semibold text-ink">
                      Recent sales
                    </h2>
                    <p className="mt-0.5 text-xs text-muted">
                      Latest completed orders in the selected period
                    </p>
                  </div>
                }
                columns={[
                  {
                    key: "order",
                    header: "Order",
                    render: (sale) => (
                      <span className="font-mono text-xs text-muted">
                        {sale.orderId}
                      </span>
                    ),
                  },
                  {
                    key: "customer",
                    header: "Customer",
                    render: (sale) => (
                      <span className="block max-w-52 truncate text-ink">
                        {sale.email || sale.name || "Guest"}
                      </span>
                    ),
                  },
                  {
                    key: "provider",
                    header: "Provider",
                    className: "hidden xl:table-cell",
                    render: (sale) => (
                      <span className="text-muted">
                        {providerLabel(sale.provider)}
                      </span>
                    ),
                  },
                  {
                    key: "method",
                    header: "Method",
                    className: "hidden xl:table-cell",
                    render: (sale) => (
                      <span className="whitespace-nowrap text-muted">
                        {paymentMethodLabel(sale.method)}
                      </span>
                    ),
                  },
                  {
                    key: "amount",
                    header: "Amount",
                    align: "right",
                    render: (sale) => (
                      <span className="whitespace-nowrap font-semibold text-ink">
                        {currency(sale.amount)}
                      </span>
                    ),
                  },
                  {
                    key: "date",
                    header: "Date",
                    className: "hidden 2xl:table-cell",
                    render: (sale) => (
                      <span className="whitespace-nowrap text-xs text-muted">
                        {formatDate(sale.createdAt)}
                      </span>
                    ),
                  },
                  {
                    key: "status",
                    header: "Status",
                    render: (sale) => (
                      <StatusBadge
                        className={
                          sale.status === "PAID"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }
                      >
                        {sale.status}
                      </StatusBadge>
                    ),
                  },
                ]}
                renderMobileItem={(sale) => (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {sale.email || sale.name || "Guest"}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        {sale.orderId}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {providerLabel(sale.provider)} ·{" "}
                        {paymentMethodLabel(sale.method)} ·{" "}
                        {formatDate(sale.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="font-semibold text-ink">
                        {currency(sale.amount)}
                      </span>
                      <StatusBadge
                        className={
                          sale.status === "PAID"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }
                      >
                        {sale.status}
                      </StatusBadge>
                    </div>
                  </div>
                )}
              />
            </>
          )}
        </>
      )}

      <PaymentsLedger />
    </div>
  );
};

export default Sales;
