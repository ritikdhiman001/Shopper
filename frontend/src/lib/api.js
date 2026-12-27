// The API origin always comes from the deployment configuration
// (`VITE_API_URL`). There is no built-in fallback to a remote host: a build
// without the variable talks to its own origin instead of silently sending
// traffic to a production backend.
const RAW_BASE = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export const API_BASE = RAW_BASE
  ? (RAW_BASE.endsWith("/api") ? RAW_BASE : `${RAW_BASE}/api`)
  : "/api";

if (!RAW_BASE && import.meta.env.DEV) {
  console.warn(
    "[api] VITE_API_URL is not set — requests go to this origin. " +
      "Set VITE_API_URL to the backend URL.",
  );
}

const TIMEOUT = 15000;

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  const { multipart, headers, ...rest } = options;

  try {
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        ...rest,
        signal: controller.signal,
        headers: {
          ...(multipart ? {} : { "Content-Type": "application/json" }),
          ...(headers || {}),
        },
      });
    } catch (err) {
      // A timeout and a genuine network failure are both surfaced as a
      // readable message rather than a raw DOMException.
      if (err.name === "AbortError") {
        const timeoutError = new Error(
          "The server took too long to respond. Please try again.",
        );
        timeoutError.status = 0;
        throw timeoutError;
      }
      const networkError = new Error(
        "Could not reach the server. Check your connection and try again.",
      );
      networkError.status = 0;
      throw networkError;
    }

    let payload = null;
    const text = await res.text();
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { message: text };
      }
    }

    if (!res.ok) {
      const message = payload?.message || payload?.error || "Request failed";
      const error = new Error(message);
      error.status = res.status;
      throw error;
    }

    return payload;
  } finally {
    clearTimeout(timer);
  }
}

export const authHeader = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/**
 * Reads the expiry of a stored JWT without verifying it.
 *
 * This is only a client-side convenience to avoid showing a signed-in UI for a
 * token the server will reject. The server remains the only authority on
 * whether a session is valid.
 *
 * @param {string} [token] defaults to the stored token
 * @returns {boolean} true when the token is missing or already expired
 */
export const isTokenExpired = (token = localStorage.getItem("token")) => {
  if (!token) return true;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    if (!Number.isFinite(payload?.exp)) return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return false;
  }
};

/**
 * True only when a session exists AND has expired. Use this before clearing
 * a session so a visitor with no session is not treated as expired.
 */
export const hasExpiredSession = () => {
  const token = localStorage.getItem("token");
  return Boolean(token) && isTokenExpired(token);
};

/** Clears a stored session that the server would reject. */
export const clearSession = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event("auth-change"));
};

export const api = {
  get: (path, headers) => request(path, { headers }),
  post: (path, body, headers) =>
    request(path, { method: "POST", body: JSON.stringify(body), headers }),
  put: (path, body, headers) =>
    request(path, { method: "PUT", body: JSON.stringify(body), headers }),
  delete: (path, headers) => request(path, { method: "DELETE", headers }),
  postForm: (path, formData, headers) =>
    request(path, {
      method: "POST",
      body: formData,
      headers: { ...(headers || {}) },
      multipart: true,
    }),
  putForm: (path, formData, headers) =>
    request(path, {
      method: "PUT",
      body: formData,
      headers: { ...(headers || {}) },
      multipart: true,
    }),
};

export const getProducts = async (category) => {
  const query = category ? `?category=${encodeURIComponent(category)}` : "";
  const data = await api.get(`/clothes${query}`);
  // An unexpected payload shape is an error, not an empty catalogue.
  if (!Array.isArray(data?.data)) {
    throw new Error("The product catalogue came back in an unexpected format.");
  }
  return data.data;
};

export const getProduct = async (id) => {
  const data = await api.get(`/clothes/${id}`);
  return data?.data ?? null;
};

const queryString = (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  });
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
};

/** Full search results with filters, sorting and pagination. */
export const searchProducts = (params) =>
  api.get(`/search${queryString(params)}`);

/** Autocomplete products and search-term suggestions. */
export const getSearchSuggestions = (q) =>
  api.get(`/search/suggestions${queryString({ q })}`);

/**
 * Approved reviews plus the rating summary for one product.
 */
export const getProductReviews = (productId, params) =>
  api.get(`/clothes/${encodeURIComponent(productId)}/reviews${queryString(params)}`);

/** The signed-in customer's own review for a product, whatever its status. */
export const getMyReview = (productId) =>
  api.get(`/reviews/mine${queryString({ productId })}`, authHeader());

export const createReview = (productId, formData) =>
  api.postForm(
    `/clothes/${encodeURIComponent(productId)}/reviews`,
    formData,
    authHeader(),
  );

export const updateReview = (id, formData) =>
  api.putForm(`/reviews/${encodeURIComponent(id)}`, formData, authHeader());

export const deleteReview = (id) =>
  api.delete(`/reviews/${encodeURIComponent(id)}`, authHeader());

export const getAdminReviews = (params) =>
  api.get(`/admin/reviews${queryString(params)}`, authHeader());

export const moderateReview = (id, status) =>
  api.put(`/admin/reviews/${encodeURIComponent(id)}`, { status }, authHeader());

export const login = (credentials) => api.post("/login", credentials);
export const register = (payload) => api.post("/register", payload);

/**
 * The signed-in customer's own profile and saved addresses.
 *
 * Only the fields the server allows to change are sent when the profile is
 * updated — role, id and the avatar are rejected by the API.
 */
export const getMyProfile = () => api.get("/profile", authHeader());

export const updateMyProfile = (payload) =>
  api.put("/profile", payload, authHeader());

export const changeMyPassword = (payload) =>
  api.put("/profile/password", payload, authHeader());

/** Uploads a profile photo. The server stores it on Cloudinary. */
export const uploadMyAvatar = (file) => {
  const form = new FormData();
  form.append("avatar", file);
  return api.postForm("/profile/avatar", form, authHeader());
};

export const listMyAddresses = () => api.get("/profile/addresses", authHeader());

export const createMyAddress = (payload) =>
  api.post("/profile/addresses", payload, authHeader());

export const updateMyAddress = (id, payload) =>
  api.put(`/profile/addresses/${encodeURIComponent(id)}`, payload, authHeader());

export const deleteMyAddress = (id) =>
  api.delete(`/profile/addresses/${encodeURIComponent(id)}`, authHeader());

export const setDefaultMyAddress = (id) =>
  api.put(`/profile/addresses/${encodeURIComponent(id)}/default`, {}, authHeader());

export const createPayment = (payload) =>
  api.post("/payments", payload, authHeader());

/** Whether online payment is available, and the public key id to use. */
export const getRazorpayConfig = () => api.get("/payments/razorpay/config");

/** Creates a Razorpay order for one checkout attempt. */
export const createRazorpayOrder = (payload) =>
  api.post("/payments/razorpay/order", payload, authHeader());

/** Confirms a payment with the server after Checkout returns. */
export const verifyRazorpayPayment = (payload) =>
  api.post("/payments/razorpay/verify", payload, authHeader());

export const getPayments = () => api.get("/admin/payments", authHeader());

/** The signed-in customer's order history. */
export const getMyOrders = (params) =>
  api.get(`/orders${queryString(params)}`, authHeader());

/** One of the customer's own orders. */
export const getOrder = (id) =>
  api.get(`/orders/${encodeURIComponent(id)}`, authHeader());

/** Download the invoice PDF for an order (customer or admin). */
export const downloadOrderInvoice = async (id, admin = false) => {
  const url = admin
    ? `/admin/orders/${encodeURIComponent(id)}/invoice`
    : `/orders/${encodeURIComponent(id)}/invoice`;

  const res = await fetch(`${API_BASE}${url}`, {
    headers: { ...authHeader() },
    credentials: "include",
  });

  if (!res.ok) {
    const text = await res.text();
    let message = "Invoice download failed";
    try {
      const payload = JSON.parse(text);
      message = payload?.message || payload?.error || message;
    } catch {
      if (text?.trim()) message = text.trim();
    }
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }

  const blob = await res.blob();
  if (blob.type && blob.type !== "application/pdf") {
    throw new Error("The server did not return a PDF invoice.");
  }
  return blob;
};

/** Guest tracking: order number plus the checkout email. */
export const trackOrder = (orderNumber, email) =>
  api.get(`/orders/track${queryString({ orderNumber, email })}`);

/** Paginated, searchable admin order list. */
export const getAdminOrders = (params) =>
  api.get(`/admin/orders${queryString(params)}`, authHeader());

export const getAdminOrder = (id) =>
  api.get(`/admin/orders/${encodeURIComponent(id)}`, authHeader());

/** Moves an order forward and appends a timeline event. */
export const updateAdminOrderStatus = (id, status, message) =>
  api.put(
    `/admin/orders/${encodeURIComponent(id)}/status`,
    { status, message },
    authHeader(),
  );

/** Saves courier, tracking link and estimated delivery for an order. */
export const updateAdminOrderShipment = (id, shipment) =>
  api.put(
    `/admin/orders/${encodeURIComponent(id)}/shipment`,
    shipment,
    authHeader(),
  );

/** Paginated, filterable admin notification history. */
export const getNotifications = (params) =>
  api.get(`/admin/notifications${queryString(params)}`, authHeader());

/** Cheap unread badge count for polling. */
export const getUnreadNotificationCount = () =>
  api.get("/admin/notifications/unread-count", authHeader());

export const updateNotification = (id, isRead) =>
  api.put(`/admin/notifications/${encodeURIComponent(id)}`, { isRead }, authHeader());

export const markAllNotificationsRead = () =>
  api.put("/admin/notifications/read-all", {}, authHeader());

export const deleteNotification = (id) =>
  api.delete(`/admin/notifications/${encodeURIComponent(id)}`, authHeader());

/** Deletes read notifications by default; `scope="all"` clears everything. */
export const clearNotifications = (scope = "read") =>
  api.delete(`/admin/notifications?scope=${encodeURIComponent(scope)}`, authHeader());

/** Aggregated sales analytics for a date range. */
export const getAnalytics = (params) =>
  api.get(`/admin/analytics${queryString(params)}`, authHeader());

export const subscribeNewsletter = (email) => api.post("/newsletter", { email });

/**
 * Handles an expired or rejected admin session.
 *
 * Only a 401 means the session is no longer valid, so only a 401 clears the
 * stored session and redirects. A 403 means the session is fine but the
 * account is not allowed to perform the action — signing the admin out for
 * that would destroy a working session and hide the real problem.
 *
 * Returns true when the session was invalid and the admin was redirected to
 * the login screen. A transient network failure returns false so the page can
 * show an error instead of silently signing the admin out.
 */
export const handleAdminAuthFailure = (error) => {
  if (error?.status !== 401) return false;
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event("auth-change"));
  window.location.href = "/adminlogin";
  return true;
};
