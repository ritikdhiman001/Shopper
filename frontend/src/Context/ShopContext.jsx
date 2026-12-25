import { useCallback, useEffect, useMemo, useState } from "react";
import { getProducts } from "../lib/api";
import { ShopContext, COUPONS } from "./ShopState";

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

const ShopContextProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState(() => readStorage("cart", {}));
  const [wishlist, setWishlist] = useState(() => readStorage("wishlist", []));
  const [orders, setOrders] = useState(() => readStorage("orders", []));
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState(null);
  const [coupon, setCoupon] = useState(() => readStorage("coupon", null));
  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [query, setQuery] = useState("");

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
  useEffect(() => writeStorage("orders", orders), [orders]);
  useEffect(() => writeStorage("coupon", coupon), [coupon]);

  const addToCart = useCallback((id, qty = 1) => {
    setCartItems((prev) => ({
      ...prev,
      [id]: (prev[id] || 0) + qty,
    }));
  }, []);

  const removeFromCart = useCallback((id) => {
    setCartItems((prev) => {
      const next = { ...prev };
      if (!next[id]) return next;
      next[id] -= 1;
      if (next[id] <= 0) delete next[id];
      return next;
    });
  }, []);

  const setQuantity = useCallback((id, qty) => {
    setCartItems((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[id];
      else next[id] = qty;
      return next;
    });
  }, []);

  const clearCart = useCallback(() => setCartItems({}), []);

  const toggleWishlist = useCallback((id) => {
    setWishlist((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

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
      cartDetails.reduce(
        (sum, item) => sum + Number(item.product.discountPrice) * item.qty,
        0,
      ),
    [cartDetails],
  );

  const shipping = useMemo(() => {
    if (!cartDetails.length) return 0;
    if (subtotal >= 999) return 0;
    if (coupon && COUPONS[coupon]?.type === "shipping") return 0;
    return 79;
  }, [cartDetails.length, subtotal, coupon]);

  const discount = useMemo(() => {
    if (!coupon) return 0;
    const rule = COUPONS[coupon];
    if (!rule) return 0;
    if (rule.type === "percent") return Math.round((subtotal * rule.value) / 100);
    if (rule.type === "flat") return Math.min(rule.value, subtotal);
    return 0;
  }, [coupon, subtotal]);

  const total = Math.max(0, subtotal - discount + shipping);

  const applyCoupon = useCallback((code) => {
    const key = String(code || "").trim().toUpperCase();
    if (!key) return { ok: false, message: "Enter a coupon code" };
    if (!COUPONS[key]) return { ok: false, message: "Invalid coupon code" };
    setCoupon(key);
    return { ok: true, message: `Coupon ${key} applied` };
  }, []);

  const removeCoupon = useCallback(() => setCoupon(null), []);

  const placeOrder = useCallback(
    (payload) => {
      const order = {
        id: `ORD-${Date.now().toString(36).toUpperCase()}`,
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
        total,
        coupon,
        ...payload,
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
    return products.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6);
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
    removeFromCart,
    setQuantity,
    clearCart,
    wishlist,
    toggleWishlist,
    products,
    productsLoading,
    productsError,
    orders,
    placeOrder,
    updateOrderStatus,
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
