import {
  siteUrl,
  getSiteUrl,
  emailsEnabled,
} from "./config.js";
import {
  enqueueEmail,
  getAdminRecipients,
  marketingEnabled,
  orderUpdatesEnabled,
} from "./service.js";
import {
  adminNewCustomerTemplate,
  adminNewOrderTemplate,
  adminNewReviewTemplate,
  adminPaymentFailedTemplate,
  orderConfirmationTemplate,
  orderStatusTemplate,
  passwordResetTemplate,
  paymentFailedTemplate,
  paymentSuccessTemplate,
  renderLayout,
  welcomeTemplate,
} from "./templates.js";
import {
  preferencesUrl,
  resetPasswordUrl,
  unsubscribeUrl,
} from "./tokens.js";

/**
 * Domain-specific email triggers.
 *
 * Every helper is fire-and-forget from the caller's point of view: it swallows
 * its own errors (and `enqueueEmail` never throws), so email is always a side
 * effect and never part of the business transaction.
 */

const safe = async (label, fn) => {
  // Skip the whole trigger (including recipient lookups) when email is off,
  // which keeps the test suite free of database side effects.
  if (!emailsEnabled()) return null;
  try {
    return await fn();
  } catch (error) {
    console.error(`[email] ${label} failed:`, error?.message || error);
    return null;
  }
};

const moneyOrder = (order = {}) => ({
  orderNumber: order.orderNumber || order.orderId || order.checkoutId || "",
  total: Number(order.total ?? order.amount ?? 0),
  subtotal: Number(order.subtotal ?? 0),
  discount: Number(order.discount ?? 0),
  shipping: Number(order.shipping ?? 0),
  items: Array.isArray(order.items) ? order.items : [],
  address:
    order.address ||
    [order.city, order.state, order.zip].filter(Boolean).join(", ") ||
    "",
});

const orderPreferenceUser = (source = {}) => source.userId || null;

export const queueWelcomeEmail = (user, { shopUrl = siteUrl("/") } = {}) =>
  safe("welcome", async () => {
    if (!user?.email) return null;
    const template = welcomeTemplate({
      name: user.name || "there",
      shopUrl,
      preferencesUrl: preferencesUrl(user.id),
    });
    return enqueueEmail({
      type: "welcome",
      to: user.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `welcome:${user.id}`,
      metadata: { userId: user.id },
    });
  });

export const queueAdminNewCustomer = (user) =>
  safe("admin-new-customer", async () => {
    if (!user?.email) return null;
    const recipients = await getAdminRecipients("notifyNewCustomer");
    if (!recipients.length) return null;
    const template = adminNewCustomerTemplate({
      customer: user,
      adminUrl: siteUrl("/admin/users"),
    });
    return enqueueEmail({
      type: "admin_new_customer",
      to: recipients,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `admin-new-customer:${user.id}`,
      metadata: { userId: user.id },
    });
  });

export const queueOrderConfirmation = (order) =>
  safe("order-confirmation", async () => {
    const email = order?.email;
    if (!email) return null;
    const model = moneyOrder(order);
    const template = orderConfirmationTemplate({
      name: order.customerName || order.name || "there",
      order: model,
      orderUrl: siteUrl("/orders"),
      preferencesUrl: preferencesUrl(orderPreferenceUser(order)),
    });
    return enqueueEmail({
      type: "order_confirmation",
      to: email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `order-confirmation:${order.checkoutId || order.id || order.orderId}`,
      metadata: { orderId: order.checkoutId || order.orderId || null },
    });
  });

export const queuePaymentSuccess = (payment, order) =>
  safe("payment-success", async () => {
    if (!payment?.email) return null;
    const model = moneyOrder({
      ...(order || {}),
      total: payment.amount,
      subtotal: payment.subtotal,
      discount: payment.discount,
      shipping: payment.shipping,
      items: order?.items || payment.items,
      orderNumber: order?.orderNumber || payment.orderId,
    });
    const template = paymentSuccessTemplate({
      name: (order && order.customerName) || payment.name || "there",
      order: model,
      orderUrl: siteUrl("/orders"),
      preferencesUrl: preferencesUrl(payment.userId),
    });
    return enqueueEmail({
      type: "payment_success",
      to: payment.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `payment-success:${payment.razorpayPaymentId || payment.orderId}`,
      metadata: { orderId: payment.orderId },
    });
  });

export const queuePaymentFailed = (payment, reason = "") =>
  safe("payment-failed", async () => {
    if (!payment?.email) return null;
    const template = paymentFailedTemplate({
      name: payment.name || "there",
      orderNumber: payment.orderId,
      amount: payment.amount,
      reason: reason || payment.failureReason || "",
      retryUrl: siteUrl("/checkout"),
      preferencesUrl: preferencesUrl(payment.userId),
    });
    return enqueueEmail({
      type: "payment_failed",
      to: payment.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `payment-failed:${payment.razorpayPaymentId || payment.orderId}`,
      metadata: { orderId: payment.orderId, reason: reason || null },
    });
  });

export const queueOrderStatusUpdate = (order, status, message = "") =>
  safe("order-status", async () => {
    if (!order?.email) return null;
    if (!(await orderUpdatesEnabled(order.userId))) return null;

    const template = orderStatusTemplate({
      name: order.customerName || "there",
      orderNumber: order.orderNumber || order.checkoutId || "",
      status,
      message,
      orderUrl: siteUrl("/orders"),
      preferencesUrl: preferencesUrl(order.userId),
    });
    return enqueueEmail({
      type: "order_status",
      to: order.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `order-status:${order.id || order.orderNumber}:${status}`,
      metadata: { orderId: order.id || null, status },
    });
  });

export const queueAdminNewOrder = (order) =>
  safe("admin-new-order", async () => {
    const recipients = await getAdminRecipients("notifyNewOrder");
    if (!recipients.length) return null;
    const template = adminNewOrderTemplate({
      order: {
        ...moneyOrder(order),
        customerName: order.customerName || order.name || "",
      },
      adminUrl: siteUrl("/admin/orders"),
    });
    return enqueueEmail({
      type: "admin_new_order",
      to: recipients,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `admin-new-order:${order.checkoutId || order.id || order.orderId}`,
      metadata: { orderId: order.checkoutId || order.orderId || null },
    });
  });

export const queueAdminPaymentFailed = (payment, reason = "") =>
  safe("admin-payment-failed", async () => {
    const recipients = await getAdminRecipients("notifyFailedPayment");
    if (!recipients.length) return null;
    const template = adminPaymentFailedTemplate({
      orderId: payment?.orderId || "",
      amount: payment?.amount || 0,
      reason: reason || payment?.failureReason || "",
      adminUrl: siteUrl("/admin/sales"),
    });
    return enqueueEmail({
      type: "admin_payment_failed",
      to: recipients,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `admin-payment-failed:${
        payment?.razorpayPaymentId || payment?.orderId || "unknown"
      }`,
      metadata: { orderId: payment?.orderId || null },
    });
  });

export const queueAdminNewReview = (review, product) =>
  safe("admin-new-review", async () => {
    const recipients = await getAdminRecipients("notifyNewReview");
    if (!recipients.length) return null;
    const template = adminNewReviewTemplate({
      review: {
        author:
          String(review.user?.name || "").trim().split(/\s+/)[0] || "A customer",
        productName: product?.name || review.product?.name || "",
        rating: review.rating,
        comment: review.comment,
      },
      adminUrl: siteUrl("/admin/reviews"),
    });
    return enqueueEmail({
      type: "admin_new_review",
      to: recipients,
      subject: template.subject,
      html: template.html,
      text: template.text,
      dedupeKey: `admin-new-review:${review.id}`,
      metadata: { reviewId: review.id, productId: product?.id || null },
    });
  });

export const queuePasswordResetEmail = (
  user,
  rawToken,
  { expiresInMinutes = 60 } = {},
) =>
  safe("password-reset", async () => {
    if (!user?.email) return null;
    const template = passwordResetTemplate({
      name: user.name || "there",
      resetUrl: resetPasswordUrl(rawToken),
      expiresInMinutes,
      preferencesUrl: preferencesUrl(user.id),
    });
    return enqueueEmail({
      type: "password_reset",
      to: user.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      metadata: { userId: user.id },
    });
  });

/** Marketing mail is opt-in and always carries an unsubscribe link. */
export const queueMarketingEmail = async (
  user,
  { subject, heading, body, ctaLabel = "Shop now", ctaUrl = siteUrl("/") },
) =>
  safe("marketing", async () => {
    if (!user?.email) return null;
    if (!(await marketingEnabled(user.id))) return null;
    const html = renderLayout({
      preheader: heading,
      badge: "Newsletter",
      heading,
      body,
      cta: ctaUrl
        ? `<p style="margin:22px 0 0;"><a href="${ctaUrl}" style="display:inline-block;padding:12px 24px;border-radius:12px;background:#ff5a1f;color:#fff;font-weight:700;text-decoration:none;">${ctaLabel}</a></p>`
        : "",
      marketing: true,
      preferencesUrl: unsubscribeUrl(user.id),
    });
    return enqueueEmail({
      type: "marketing",
      to: user.email,
      subject,
      html,
      text: `${heading}\n\n${String(body).replace(/<[^>]+>/g, " ")}\n\nUnsubscribe: ${unsubscribeUrl(user.id)}`,
      metadata: { userId: user.id, site: getSiteUrl() },
    });
  });
