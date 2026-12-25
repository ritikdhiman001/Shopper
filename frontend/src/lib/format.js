export const currency = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;

export const discountPercent = (price, discountPrice) => {
  const p = Number(price);
  const d = Number(discountPrice);
  if (!p || p <= d) return 0;
  return Math.round(((p - d) / p) * 100);
};

export const formatDate = (value) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

export const CATEGORY_LABELS = {
  MEN: "Men",
  WOMEN: "Women",
  KIDS: "Kids",
};

export const CATEGORY_ROUTES = {
  mens: "MEN",
  womens: "WOMEN",
  kids: "KIDS",
};

export const ORDER_STATUS = {
  PLACED: { label: "Order placed", tone: "bg-amber-50 text-amber-700" },
  PACKED: { label: "Packed", tone: "bg-sky-50 text-sky-700" },
  SHIPPED: { label: "Shipped", tone: "bg-indigo-50 text-indigo-700" },
  DELIVERED: { label: "Delivered", tone: "bg-emerald-50 text-emerald-700" },
};
