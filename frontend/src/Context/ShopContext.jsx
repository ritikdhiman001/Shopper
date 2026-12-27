import { useCallback, useEffect, useMemo, useState } from "react";
import { clearSession, getProducts, hasExpiredSession } from "../lib/api";
import {
  buildOrderId,
  FREE_SHIPPING_THRESHOLD,
  MAX_QUANTITY,
  SHIPPING_FEE,
} from "../lib/format";
import {
  COMPARE_LIMIT,
  removeCompareId,
  sanitizeCompare,
  toggleCompareId,
} from "../lib/compare";
import { ShopContext, COUPONS } from "./ShopState";

/**
 * Fields a caller may supply to `placeOrder` in addition to the ones handled
 * explicitly there. Anything outside this list is dropped so a caller can
 * never override the computed items, totals or status.
 */
const ORDER_EXTRA_FIELDS = [
  "delivery",
  "notes",
  "paymentId",
  "paymentRecordedAt",
  "orderNumber",
];

const readStorage = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeStorage = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
};

const readUser = () => {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const ShopContextProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState(() => readStorage("cart", {}));
  const [wishlist, setWishlist] = useState(() => readStorage("wishlist", []));
  const [compare, setCompare] = useState(() =>
    sanitizeCompare(readStorage("shopper-compare", [])),
  );
  const [orders, setOrders] = useState(() => readStorage("orders", []));
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState(null);
  const [coupon, setCoupon] = useState(() => readStorage("coupon", null));
  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [user, setUser] = useState(() => readUser());

  useEffect(() => {
<<<<<<< HEAD
    fetch(import.meta.env.VITE_API_URL + "/clothes")
      .then((res) => res.json())
      .then((data) => setProducts(data.data));
=======
    const syncUser = () => {
      // An expired token must not keep the shopper in a signed-in state.
      if (hasExpiredSession()) {
        clearSession();
        setUser(null);
        return;
      }
      setUser(readUser());
    };
    window.addEventListener("storage", syncUser);
    window.addEventListener("auth-change", syncUser);
    return () => {
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("auth-change", syncUser);
    };
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
  }, []);

  // Check the token expiry once on mount so a shopper returning to a tab
  // with an expired session is signed out immediately.
  useEffect(() => {
    if (hasExpiredSession()) {
      clearSession();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getProducts()
      .then((data) => {
        if (active) setProducts(data);
      })
      .catch(() => {
        if (active) setProductsError("Unable to load products");
      })
      .finally(() => {
        if (active) setProductsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => writeStorage("cart", cartItems), [cartItems]);
  useEffect(() => writeStorage("wishlist", wishlist), [wishlist]);
  useEffect(() => writeStorage("shopper-compare", compare), [compare]);
  useEffect(() => writeStorage("orders", orders), [orders]);
  useEffect(() => writeStorage("coupon", coupon), [coupon]);

  // Drop cart lines for products that no longer exist on the backend. Only
  // runs once the catalogue has actually loaded, so a failed fetch never
  // wipes a shopper's bag.
  useEffect(() => {
    if (productsLoading || productsError || !products.length) return;
    setCartItems((prev) => {
      const valid = new Set(products.map((p) => String(p.id)));
      const next = Object.fromEntries(
        Object.entries(prev).filter(([id]) => valid.has(String(id))),
      );
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, [products, productsLoading, productsError]);

  // Drop compare entries for products that no longer exist, mirroring the
  // cart prune so a stale id never leaves a blank column on the compare page.
  useEffect(() => {
    if (productsLoading || productsError || !products.length) return;
    setCompare((prev) => {
      const valid = new Set(products.map((p) => String(p.id)));
      const next = prev.filter((id) => valid.has(String(id)));
      return next.length === prev.length ? prev : next;
    });
  }, [products, productsLoading, productsError]);

  const addToCart = useCallback((id, qty = 1) => {
    setCartItems((prev) => ({
      ...prev,
      [id]: Math.min(MAX_QUANTITY, (prev[id] || 0) + qty),
    }));
  }, []);

  const addManyToCart = useCallback((ids = []) => {
    setCartItems((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        next[id] = Math.min(MAX_QUANTITY, (next[id] || 0) + 1);
      });
      return next;
    });
  }, []);

  const removeFromCart = useCallback((id) => {
    setCartItems((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const setQuantity = useCallback((id, qty) => {
    setCartItems((prev) => {
      const next = { ...prev };
      if (qty <= 0) {
        delete next[id];
        return next;
      }
      next[id] = Math.min(MAX_QUANTITY, qty);
      return next;
    });
  }, []);

  const clearCart = useCallback(() => setCartItems({}), []);

  const toggleWishlist = useCallback((id) => {
    setWishlist((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  /**
   * Adds/removes a product from the comparison list.
   * @returns {"added" | "removed" | "full"} lets callers show the right toast.
   */
  const toggleCompare = useCallback(
    (id) => {
      const result = toggleCompareId(compare, id);
      setCompare(result.list);
      return result.status;
    },
    [compare],
  );

  const removeCompare = useCallback((id) => {
    setCompare((prev) => removeCompareId(prev, id));
  }, []);

  const clearCompare = useCallback(() => setCompare([]), []);

  const isComparing = useCallback(
    (id) => compare.some((item) => String(item) === String(id)),
    [compare],
  );

  const cartCount = useMemo(
    () => Object.values(cartItems).reduce((a, b) => a + b, 0),
    [cartItems],
  );

  const cartDetails = useMemo(
    () =>
      Object.entries(cartItems)
        .map(([id, qty]) => {
          const product = products.find((p) => String(p.id) === String(id));
          return product ? { product, qty } : null;
        })
        .filter(Boolean),
    [cartItems, products],
  );

  const subtotal = useMemo(
    () =>
      Math.round(
        cartDetails.reduce(
          (sum, item) => sum + Number(item.product.discountPrice) * item.qty,
          0,
        ) * 100,
      ) / 100,
    [cartDetails],
  );

  const discount = useMemo(() => {
    if (!coupon) return 0;
    const rule = COUPONS[coupon];
    if (!rule) return 0;
    if (rule.type === "percent") return Math.round((subtotal * rule.value) / 100);
    if (rule.type === "flat") return Math.min(rule.value, subtotal);
    return 0;
  }, [coupon, subtotal]);

  const discountedSubtotal = Math.max(0, subtotal - discount);

  // Mirrors `backend/src/lib/pricing.js` exactly: free shipping is based on
  // the amount payable after any discount, so the displayed total always
  // matches the amount the server charges.
  const shipping = useMemo(() => {
    if (!cartDetails.length) return 0;
    if (discountedSubtotal >= FREE_SHIPPING_THRESHOLD) return 0;
    if (coupon && COUPONS[coupon]?.type === "shipping") return 0;
    return SHIPPING_FEE;
  }, [cartDetails.length, discountedSubtotal, coupon]);

  const total = Math.round((discountedSubtotal + shipping) * 100) / 100;

  const applyCoupon = useCallback((code) => {
    const key = String(code || "").trim().toUpperCase();
    if (!key) return { ok: false, message: "Enter a coupon code" };
    if (!COUPONS[key]) return { ok: false, message: "Invalid coupon code" };
    setCoupon(key);
    return { ok: true, message: `Coupon ${key} applied` };
  }, []);

  const removeCoupon = useCallback(() => setCoupon(null), []);

  const placeOrder = useCallback(
    (payload = {}) => {
      const customer = payload.customer || {};
      const {
        id,
        payment,
        paymentLabel,
        paymentStatus,
        address,
        total: authoritativeTotal,
      } = payload;

      const extra = {};
      for (const key of ORDER_EXTRA_FIELDS) {
        if (payload[key] !== undefined) extra[key] = payload[key];
      }

      const order = {
        id: id || buildOrderId(),
        createdAt: new Date().toISOString(),
        status: "PLACED",
        items: cartDetails.map((entry) => ({
          id: entry.product.id,
          name: entry.product.name,
          image: entry.product.image,
          price: Number(entry.product.discountPrice),
          qty: entry.qty,
        })),
        subtotal,
        discount,
        shipping,
        // Prefer the server-calculated total when one was returned.
        total:
          typeof authoritativeTotal === "number" && authoritativeTotal >= 0
            ? authoritativeTotal
            : total,
        coupon,
        ...extra,
        customer: {
          ...customer,
          name: customer.name || customer.fullName || "",
        },
        payment,
        paymentLabel,
        paymentStatus: paymentStatus || "RECORDED",
        address,
      };
      setOrders((prev) => [order, ...prev]);
      setCartItems({});
      setCoupon(null);
      return order;
    },
    [cartDetails, subtotal, discount, shipping, total, coupon],
  );

  const updateOrderStatus = useCallback((id, status) => {
    setOrders((prev) =>
      prev.map((order) => (order.id === id ? { ...order, status } : order)),
    );
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const name = String(p.name || "").toLowerCase();
        const category = String(p.category || "").toLowerCase();
        const description = String(p.description || "").toLowerCase();
        return (
          name.includes(q) || category.includes(q) || description.includes(q)
        );
      })
      .slice(0, 6);
  }, [products, query]);

  const value = {
    cartItems,
    cartDetails,
    cartCount,
    subtotal,
    shipping,
    discount,
    total,
    coupon,
    applyCoupon,
    removeCoupon,
    addToCart,
    addManyToCart,
    removeFromCart,
    setQuantity,
    clearCart,
    wishlist,
    toggleWishlist,
    compare,
    compareLimit: COMPARE_LIMIT,
    toggleCompare,
    removeCompare,
    clearCompare,
    isComparing,
    products,
    productsLoading,
    productsError,
    orders,
    placeOrder,
    updateOrderStatus,
    user,
    query,
    setQuery,
    searchResults,
    searchOpen,
    setSearchOpen,
    cartOpen,
    setCartOpen,
    getTotalCartItems: () => cartCount,
    getTotalCartAmount: () => total,
  };

  return (
    <ShopContext.Provider value={value}>{children}</ShopContext.Provider>
  );
};

export default ShopContextProvider;
