import { paymentMethodLabel } from "./format";
import { providerLabel } from "./dashboardMetrics";

const csvCell = (value) => {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const toCsv = (rows) =>
  rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

/** Builds a multi-section CSV report from the already-fetched real data. */
export const buildAnalyticsCsv = (data, query) => {
  if (!data) return "";
  const {
    summary,
    series = [],
    topProducts = [],
    categories = [],
    coupons = [],
    payments = [],
    recent = [],
  } = data;

  const rows = [
    ["Shopper sales report"],
    ["From", query.from, "To", query.to, "Interval", query.interval],
    ["Generated", new Date().toISOString()],
    [],
    ["Summary"],
    ["Metric", "Current", "Previous", "Growth %"],
    [
      "Revenue",
      summary.revenue,
      summary.previous.revenue,
      summary.growth.revenue ?? "New",
    ],
    [
      "Orders",
      summary.orders,
      summary.previous.orders,
      summary.growth.orders ?? "New",
    ],
    [
      "Average order value",
      summary.aov,
      summary.previous.aov,
      summary.growth.aov ?? "New",
    ],
    ["Units sold", summary.unitsSold, "", ""],
    ["Discounts", summary.discount, "", ""],
    ["Shipping collected", summary.shipping, "", ""],
    [],
    ["Revenue and orders trend"],
    ["Period", "Revenue", "Orders"],
    ...series.map((point) => [point.bucket, point.revenue, point.orders]),
    [],
    ["Top products"],
    ["Product", "Category", "Units", "Revenue"],
    ...topProducts.map((product) => [
      product.name,
      product.category,
      product.units,
      product.revenue,
    ]),
    [],
    ["Categories"],
    ["Category", "Units", "Revenue", "Share %"],
    ...categories.map((category) => [
      category.category,
      category.units,
      category.revenue,
      category.share,
    ]),
    [],
    ["Coupons and discounts"],
    ["Coupon", "Orders", "Discount", "Revenue"],
    ...coupons.map((coupon) => [
      coupon.code,
      coupon.uses,
      coupon.discount,
      coupon.revenue,
    ]),
    [],
    ["Payment breakdown"],
    ["Provider", "Method", "Orders", "Revenue"],
    ...payments.map((row) => [
      providerLabel(row.provider),
      paymentMethodLabel(row.method),
      row.orders,
      row.revenue,
    ]),
    [],
    ["Recent sales"],
    ["Order", "Customer", "Provider", "Method", "Amount", "Status", "Date"],
    ...recent.map((sale) => [
      sale.orderId,
      sale.email || "Guest",
      providerLabel(sale.provider),
      paymentMethodLabel(sale.method),
      sale.amount,
      sale.status,
      sale.createdAt,
    ]),
  ];

  return toCsv(rows);
};

/** Downloads the current analytics period as a CSV file. */
export const downloadAnalyticsCsv = (data, query) => {
  const csv = buildAnalyticsCsv(data, query);
  if (!csv) return;
  const blob = new Blob([`\ufeff${csv}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `shopper-sales-${query.from}_to_${query.to}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
