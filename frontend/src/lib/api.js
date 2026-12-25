const RAW_BASE = import.meta.env.VITE_API_URL || "https://shopper-be-kappa.vercel.app";

export const API_BASE = `${RAW_BASE.replace(/\/+$/, "")}/api`;

const TIMEOUT = 15000;

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  const { multipart, headers, ...rest } = options;

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        ...(multipart ? {} : { "Content-Type": "application/json" }),
        ...(headers || {}),
      },
    });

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
  return Array.isArray(data?.data) ? data.data : [];
};

export const getProduct = async (id) => {
  const data = await api.get(`/clothes/${id}`);
  return data?.data ?? null;
};

export const login = (credentials) => api.post("/login", credentials);
export const register = (payload) => api.post("/register", payload);

export const createPayment = (payload) =>
  api.post("/payments", payload, authHeader());

export const getPayments = () => api.get("/admin/payments", authHeader());
