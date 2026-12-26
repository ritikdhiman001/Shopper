/**
 * Responsive, table-based HTML email templates for Shopper.
 *
 * All templates return `{ subject, html, text }`. They are pure functions so
 * they can be previewed and tested without a provider or a database.
 */

const BRAND = "#ff5a1f";
const BRAND_SOLID = "#cc3a08";
const INK = "#0b0b0f";
const MUTED = "#6b7280";
const FAINT = "#9ca3af";
const LINE = "#e5e7eb";
const MIST = "#f6f6f4";

export const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const formatMoney = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return "₹0";
  return `₹${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(number)}`;
};

const oneLine = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

const ORDER_STATUS_COPY = {
  PLACED: {
    label: "Order placed",
    tone: "#2563eb",
    message: "We have received your order and will confirm it shortly.",
  },
  CONFIRMED: {
    label: "Order confirmed",
    tone: "#0e9f6e",
    message: "Your order is confirmed and will be prepared for dispatch.",
  },
  PROCESSING: {
    label: "Processing",
    tone: "#d97706",
    message: "We are packing your items and getting them ready to ship.",
  },
  SHIPPED: {
    label: "Shipped",
    tone: "#7c3aed",
    message: "Your order is on its way. You can follow its progress any time.",
  },
  OUT_FOR_DELIVERY: {
    label: "Out for delivery",
    tone: "#0284c7",
    message: "Your parcel is out for delivery and should arrive soon.",
  },
  DELIVERED: {
    label: "Delivered",
    tone: "#0e9f6e",
    message: "Your order has been delivered. We hope you love it!",
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "#dc2626",
    message: "Your order has been cancelled. If this was unexpected, contact us.",
  },
};

export const orderStatusCopy = (status) =>
  ORDER_STATUS_COPY[String(status || "").toUpperCase()] || {
    label: String(status || "Updated"),
    tone: MUTED,
    message: "Your order status has been updated.",
  };

const button = (href, label) => {
  if (!href) return "";
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px;">
    <tr>
      <td align="center" style="border-radius:12px;background:${BRAND};">
        <a href="${escapeHtml(href)}" target="_blank" rel="noopener"
           style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">
          ${escapeHtml(label)}
        </a>
      </td>
    </tr>
  </table>`;
};

const statusPill = (label, tone) => `
  <span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${tone}1a;color:${tone};font-size:12px;font-weight:700;letter-spacing:0.02em;text-transform:uppercase;">
    ${escapeHtml(label)}
  </span>`;

/**
 * The shared shell. Keeps a preheader for the inbox preview, a branded header,
 * the content card and a quiet footer.
 */
export const renderLayout = ({
  preheader = "",
  heading,
  intro = "",
  body = "",
  cta = "",
  footerNote = "",
  preferencesUrl = "",
  marketing = false,
  badge = "",
}) => {
  const manage = preferencesUrl
    ? `<a href="${escapeHtml(preferencesUrl)}" target="_blank" rel="noopener" style="color:${MUTED};text-decoration:underline;">${
        marketing ? "Unsubscribe" : "Manage email preferences"
      }</a>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:${MIST};-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${MIST};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;">
          <tr>
            <td style="padding:0 4px 18px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="width:40px;height:40px;border-radius:12px;background:${INK};color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:800;text-align:center;vertical-align:middle;">S</td>
                  <td style="padding-left:12px;font-family:Arial,Helvetica,sans-serif;">
                    <div style="font-size:16px;font-weight:800;letter-spacing:0.08em;color:${INK};">SHOPPER</div>
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.22em;color:${FAINT};text-transform:uppercase;">${badge ? escapeHtml(badge) : "Everyday essentials"}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;border:1px solid ${LINE};border-radius:20px;padding:36px 32px;font-family:Arial,Helvetica,sans-serif;color:${INK};">
              <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;font-weight:800;color:${INK};">${escapeHtml(heading)}</h1>
              ${intro ? `<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:${MUTED};">${intro}</p>` : ""}
              ${body}
              ${cta}
            </td>
          </tr>
          <tr>
            <td style="padding:22px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:${FAINT};text-align:center;">
              ${footerNote ? `<p style="margin:0 0 8px;color:${MUTED};">${footerNote}</p>` : ""}
              <p style="margin:0 0 6px;">Shopper · Everyday essentials, delivered.</p>
              ${manage ? `<p style="margin:0;">${manage}</p>` : ""}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

const itemRows = (items = []) =>
  (Array.isArray(items) ? items : [])
    .map((item) => {
      const name = escapeHtml(item?.name || "Item");
      const qty = Math.max(1, Number(item?.qty) || 1);
      const line = formatMoney(
        item?.lineTotal ?? (Number(item?.price) || 0) * qty,
      );
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid ${LINE};font-size:14px;color:${INK};">
          <span style="font-weight:600;">${name}</span>
          <span style="color:${MUTED};"> × ${qty}</span>
        </td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid ${LINE};font-size:14px;font-weight:600;color:${INK};white-space:nowrap;">${line}</td>
      </tr>`;
    })
    .join("");

const moneyRows = (order = {}) => {
  const rows = [
    ["Subtotal", order.subtotal],
    order.discount ? ["Discount", -Math.abs(order.discount)] : null,
    order.shipping ? ["Shipping", order.shipping] : ["Shipping", 0],
  ].filter(Boolean);

  return (
    rows
      .map(
        ([label, value]) => `<tr>
          <td style="padding:6px 0;font-size:13px;color:${MUTED};">${escapeHtml(label)}</td>
          <td align="right" style="padding:6px 0;font-size:13px;color:${MUTED};">${value < 0 ? "−" : ""}${formatMoney(Math.abs(Number(value) || 0))}</td>
        </tr>`,
      )
      .join("") +
    `<tr>
      <td style="padding:10px 0 0;font-size:15px;font-weight:800;color:${INK};">Total</td>
      <td align="right" style="padding:10px 0 0;font-size:15px;font-weight:800;color:${INK};">${formatMoney(order.total)}</td>
    </tr>`
  );
};

const orderCard = (order = {}) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 8px;background:${MIST};border-radius:14px;padding:0;">
    <tr>
      <td style="padding:16px 18px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${FAINT};">Order</div>
        <div style="margin-top:4px;font-size:16px;font-weight:800;color:${INK};">${escapeHtml(order.orderNumber || order.orderId || "")}</div>
      </td>
    </tr>
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${itemRows(order.items)}
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;">
    ${moneyRows(order)}
  </table>
  ${
    order.address
      ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:${MUTED};"><strong style="color:${INK};">Delivering to</strong><br/>${escapeHtml(order.address)}</p>`
      : ""
  }`;

// ---------------------------------------------------------------------------
// Customer emails
// ---------------------------------------------------------------------------

export const welcomeTemplate = ({
  name = "there",
  shopUrl,
  preferencesUrl,
} = {}) => ({
  subject: "Welcome to Shopper",
  html: renderLayout({
    preheader: "Your Shopper account is ready.",
    badge: "Welcome",
    heading: `Welcome, ${oneLine(name)}`,
    intro:
      "Thanks for joining Shopper. Your account is ready — sign in any time to track orders, save favourites and check out faster.",
    body: `<ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.9;color:${MUTED};">
      <li>Track every order from confirmation to delivery.</li>
      <li>Save your wishlist and compare products.</li>
      <li>Keep your delivery details ready for a one-step checkout.</li>
    </ul>`,
    cta: button(shopUrl, "Start shopping"),
    preferencesUrl,
  }),
  text: `Welcome to Shopper, ${oneLine(name)}!\n\nYour account is ready. Start shopping: ${shopUrl}\n\nManage email preferences: ${preferencesUrl || ""}`,
});

export const passwordResetTemplate = ({
  name = "there",
  resetUrl,
  expiresInMinutes = 60,
  preferencesUrl,
} = {}) => ({
  subject: "Reset your Shopper password",
  html: renderLayout({
    preheader: "Use the secure link to choose a new password.",
    badge: "Account security",
    heading: "Reset your password",
    intro: `Hi ${escapeHtml(oneLine(name))}, we received a request to reset the password for your Shopper account.`,
    body: `<p style="margin:0;font-size:14px;line-height:1.7;color:${MUTED};">
      This link expires in ${Number(expiresInMinutes) || 60} minutes and can be used once. If you did not request a reset, you can safely ignore this email — your password will not change.
    </p>`,
    cta: button(resetUrl, "Choose a new password"),
    footerNote:
      "For your security, never share this link with anyone.",
    preferencesUrl,
  }),
  text: `Reset your Shopper password (expires in ${Number(expiresInMinutes) || 60} minutes):\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
});

export const orderConfirmationTemplate = ({
  name = "there",
  order = {},
  orderUrl,
  preferencesUrl,
} = {}) => ({
  subject: `Order confirmed — ${order.orderNumber || order.orderId || "Shopper"}`,
  html: renderLayout({
    preheader: `We have your order ${order.orderNumber || ""}.`,
    badge: "Order confirmation",
    heading: "Thanks for your order",
    intro: `Hi ${escapeHtml(oneLine(name))}, we have received your order and will let you know as soon as it moves.`,
    body: orderCard(order),
    cta: button(orderUrl, "Track your order"),
    preferencesUrl,
  }),
  text: `Thanks for your order ${order.orderNumber || ""}!\n\nTotal: ${formatMoney(order.total)}\nTrack it: ${orderUrl}\n\nManage email preferences: ${preferencesUrl || ""}`,
});

export const paymentSuccessTemplate = ({
  name = "there",
  order = {},
  orderUrl,
  preferencesUrl,
} = {}) => ({
  subject: `Payment received for ${order.orderNumber || order.orderId || "your order"}`,
  html: renderLayout({
    preheader: "Your payment was successful.",
    badge: "Payment",
    heading: "Payment successful",
    intro: `Hi ${escapeHtml(oneLine(name))}, we have received your payment of <strong>${formatMoney(order.total)}</strong>. Your order is confirmed.`,
    body: orderCard(order),
    cta: button(orderUrl, "View order"),
    preferencesUrl,
  }),
  text: `Payment of ${formatMoney(order.total)} received for ${order.orderNumber || ""}.\nView order: ${orderUrl}`,
});

export const paymentFailedTemplate = ({
  name = "there",
  orderNumber = "",
  amount = 0,
  reason = "",
  retryUrl,
  preferencesUrl,
} = {}) => ({
  subject: "Your Shopper payment could not be completed",
  html: renderLayout({
    preheader: "No money has left your account for this attempt.",
    badge: "Payment",
    heading: "Payment failed",
    intro: `Hi ${escapeHtml(oneLine(name))}, we could not complete the payment${orderNumber ? ` for order <strong>${escapeHtml(orderNumber)}</strong>` : ""}.`,
    body: `<p style="margin:0;font-size:14px;line-height:1.7;color:${MUTED};">
      ${reason ? `Reason: ${escapeHtml(oneLine(reason))}.<br/><br/>` : ""}
      The order has not been charged. You can try again with a different payment method.
    </p>
    <p style="margin:14px 0 0;font-size:16px;font-weight:800;color:${INK};">Amount: ${formatMoney(amount)}</p>`,
    cta: button(retryUrl, "Try payment again"),
    footerNote:
      "If you see a pending amount with your bank, it is usually released automatically.",
    preferencesUrl,
  }),
  text: `Your payment${orderNumber ? ` for ${orderNumber}` : ""} failed. Amount: ${formatMoney(amount)}. ${reason || ""}\nTry again: ${retryUrl || ""}`,
});

export const orderStatusTemplate = ({
  name = "there",
  orderNumber = "",
  status = "PLACED",
  message = "",
  orderUrl,
  preferencesUrl,
} = {}) => {
  const copy = orderStatusCopy(status);
  return {
    subject: `${copy.label} — ${orderNumber || "your Shopper order"}`,
    html: renderLayout({
      preheader: copy.message,
      badge: "Order update",
      heading: copy.label,
      intro: `Hi ${escapeHtml(oneLine(name))}, ${escapeHtml(copy.message)}`,
      body: `${statusPill(copy.label, copy.tone)}
        ${orderNumber ? `<p style="margin:18px 0 0;font-size:14px;color:${MUTED};">Order <strong style="color:${INK};">${escapeHtml(orderNumber)}</strong></p>` : ""}
        ${message ? `<p style="margin:12px 0 0;font-size:14px;line-height:1.7;color:${MUTED};">${escapeHtml(oneLine(message))}</p>` : ""}`,
      cta: button(orderUrl, "View order"),
      preferencesUrl,
    }),
    text: `${copy.label}${orderNumber ? ` for ${orderNumber}` : ""}.\n${copy.message}\n${message || ""}\n${orderUrl || ""}`,
  };
};

// ---------------------------------------------------------------------------
// Admin alerts
// ---------------------------------------------------------------------------

export const adminNewOrderTemplate = ({
  order = {},
  adminUrl,
} = {}) => ({
  subject: `New order ${order.orderNumber || order.orderId || ""}`.trim(),
  html: renderLayout({
    preheader: "A new order needs fulfilment.",
    badge: "Admin alert",
    heading: "New order received",
    intro: `Order <strong>${escapeHtml(order.orderNumber || order.orderId || "")}</strong> has been placed${order.customerName ? ` by ${escapeHtml(order.customerName)}` : ""}.`,
    body: orderCard(order),
    cta: button(adminUrl, "Open in admin"),
  }),
  text: `New order ${order.orderNumber || order.orderId || ""} — ${formatMoney(order.total)}.\n${adminUrl || ""}`,
});

export const adminNewCustomerTemplate = ({
  customer = {},
  adminUrl,
} = {}) => ({
  subject: "New customer registered",
  html: renderLayout({
    preheader: "A new shopper just created an account.",
    badge: "Admin alert",
    heading: "New customer registered",
    intro: `<strong>${escapeHtml(customer.name || "A customer")}</strong> created an account.`,
    body: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:14px;color:${MUTED};">
      <tr><td style="padding:6px 0;">Email</td><td align="right" style="padding:6px 0;color:${INK};">${escapeHtml(customer.email || "")}</td></tr>
      <tr><td style="padding:6px 0;">Phone</td><td align="right" style="padding:6px 0;color:${INK};">${escapeHtml(customer.phone || "—")}</td></tr>
    </table>`,
    cta: button(adminUrl, "View customers"),
  }),
  text: `New customer: ${customer.name || ""} <${customer.email || ""}>`,
});

export const adminPaymentFailedTemplate = ({
  orderId = "",
  amount = 0,
  reason = "",
  adminUrl,
} = {}) => ({
  subject: `Failed payment${orderId ? ` — ${orderId}` : ""}`,
  html: renderLayout({
    preheader: "A payment attempt failed.",
    badge: "Admin alert",
    heading: "Payment failed",
    intro: `A payment attempt${orderId ? ` for <strong>${escapeHtml(orderId)}</strong>` : ""} did not complete.`,
    body: `<p style="margin:0;font-size:14px;line-height:1.7;color:${MUTED};">
      Amount: <strong style="color:${INK};">${formatMoney(amount)}</strong>
      ${reason ? `<br/>Reason: ${escapeHtml(oneLine(reason))}` : ""}
    </p>`,
    cta: button(adminUrl, "View payments"),
  }),
  text: `Failed payment ${orderId || ""} — ${formatMoney(amount)}. ${reason || ""}`,
});

export const adminNewReviewTemplate = ({
  review = {},
  adminUrl,
} = {}) => ({
  subject: `New ${review.rating || ""}-star product review`,
  html: renderLayout({
    preheader: "A customer left product feedback.",
    badge: "Admin alert",
    heading: "New product review",
    intro: `<strong>${escapeHtml(review.author || "A customer")}</strong> reviewed <strong>${escapeHtml(review.productName || "a product")}</strong>.`,
    body: `<p style="margin:0 0 6px;font-size:16px;color:${BRAND_SOLID};">${"★".repeat(Math.max(1, Math.min(5, Number(review.rating) || 1)))}<span style="color:${LINE};">${"★".repeat(5 - Math.max(1, Math.min(5, Number(review.rating) || 1)))}</span></p>
      ${review.comment ? `<p style="margin:0;font-size:14px;line-height:1.7;color:${MUTED};">“${escapeHtml(oneLine(review.comment)).slice(0, 400)}”</p>` : ""}`,
    cta: button(adminUrl, "Moderate reviews"),
  }),
  text: `New ${review.rating || ""}-star review by ${review.author || ""} on ${review.productName || ""}. ${review.comment || ""}`,
});
