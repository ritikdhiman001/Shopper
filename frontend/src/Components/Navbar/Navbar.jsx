import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  Heart,
  Menu,
  Package,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useShop } from "../../Context/ShopState";
import {
  currency,
  FREE_SHIPPING_THRESHOLD,
  MAX_QUANTITY,
} from "../../lib/format";
import { Button } from "../UI/Primitives";
import { optimizeImage } from "../../lib/image";

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/category/mens", label: "Men" },
  { to: "/category/womens", label: "Women" },
  { to: "/category/kids", label: "Kids" },
  { to: "/shop", label: "All Products" },
];

const Logo = () => (
  <Link
    to="/"
    className="flex shrink-0 items-center gap-2.5"
    aria-label="Shopper home"
  >
    <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink font-display text-lg font-bold text-white">
      S
    </span>
    <span className="font-display text-xl font-bold tracking-tight sm:text-2xl">
      SHOPPER
    </span>
  </Link>
);

const Navbar = () => {
  const navigate = useNavigate();
  const {
    cartCount,
    wishlist,
    cartOpen,
    setCartOpen,
    cartDetails,
    subtotal,
    setQuantity,
    searchOpen,
    setSearchOpen,
    query,
    setQuery,
    searchResults,
    user,
  } = useShop();

  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e) => e.key === "Escape" && setSearchOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen, setSearchOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    const onPointer = (e) => {
      if (!e.target.closest("[data-account-menu]")) setAccountOpen(false);
    };
    document.addEventListener("click", onPointer);
    return () => document.removeEventListener("click", onPointer);
  }, [accountOpen]);

  const token = Boolean(user);

  const go = (path) => {
    setMenuOpen(false);
    navigate(path);
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new Event("auth-change"));
    setAccountOpen(false);
    setMenuOpen(false);
    navigate("/login");
  };

  return (
    <>
      <div className="hidden overflow-hidden bg-ink py-2 text-white md:block">
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.2em]">
          {Array.from({ length: 2 }).map((_, dup) => (
            <div key={dup} className="flex gap-10">
              <span>
                Free shipping over {currency(FREE_SHIPPING_THRESHOLD)}
              </span>
              <span className="text-brand">New season drop</span>
              <span>Easy 7-day returns</span>
              <span className="text-brand">Flat 10% off with SHOPPER10</span>
              <span>Cash on delivery available</span>
            </div>
          ))}
        </div>
      </div>

      <header
        className={`sticky top-0 z-50 border-b bg-white/85 backdrop-blur-xl transition-all duration-300 ${
          scrolled
            ? "border-line shadow-[0_10px_30px_-24px_rgba(11,11,15,0.6)]"
            : "border-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:h-20 lg:px-10">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="grid h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-mist lg:hidden"
          >
            <Menu size={20} />
          </button>

          <Logo />

          <nav className="ml-6 hidden items-center gap-1 lg:flex">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                className={({ isActive }) =>
                  `relative rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive ? "text-ink" : "text-neutral-500 hover:text-ink"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {link.label}
                    {isActive ? (
                      <span className="absolute inset-x-3.5 -bottom-0.5 h-0.5 rounded-full bg-brand" />
                    ) : null}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              aria-label="Search"
              onClick={() => setSearchOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-mist"
            >
              <Search size={19} />
            </button>

            <Link
              to="/wishlist"
              aria-label="Wishlist"
              className="relative hidden h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-mist sm:grid"
            >
              <Heart size={19} />
              {wishlist.length ? (
                <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                  {wishlist.length}
                </span>
              ) : null}
            </Link>

            <Link
              to="/orders"
              aria-label="Orders"
              className="hidden h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-mist sm:grid"
            >
              <Package size={19} />
            </Link>

            <div className="relative" data-account-menu>
              <button
                type="button"
                aria-label="Account"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((v) => !v)}
                className="grid h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-mist"
              >
                <User size={19} />
              </button>
              {accountOpen ? (
                <div className="absolute right-0 top-11 z-50 w-48 animate-pop overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-xl">
                  {token ? (
                    <>
                      <Link
                        to="/orders"
                        onClick={() => setAccountOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-mist"
                      >
                        My Orders
                      </Link>
                      <Link
                        to="/wishlist"
                        onClick={() => setAccountOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-mist"
                      >
                        Wishlist
                      </Link>
                      <button
                        type="button"
                        onClick={logout}
                        className="block w-full rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                      >
                        Logout
                      </button>
                    </>
                  ) : (
                    <>
                      <Link
                        to="/login"
                        onClick={() => setAccountOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-mist"
                      >
                        Login
                      </Link>
                      <Link
                        to="/signup"
                        onClick={() => setAccountOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-mist"
                      >
                        Create account
                      </Link>
                    </>
                  )}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              aria-label="Open cart"
              onClick={() => setCartOpen(true)}
              className="relative grid h-9 w-9 place-items-center rounded-full bg-ink text-white transition-transform hover:scale-105 active:scale-95"
            >
              <ShoppingBag size={17} />
              {cartCount > 0 ? (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 animate-pop place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </header>

      {menuOpen ? (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div
            className="absolute inset-0 animate-fade bg-ink/40 backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-[82%] max-w-sm flex-col bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <Logo />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-mist"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="mt-8 flex flex-col gap-1">
              {LINKS.map((link, i) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMenuOpen(false)}
                  className="animate-rise rounded-xl px-3 py-3 font-display text-lg font-medium text-ink transition-colors hover:bg-mist"
                  style={{ animationDelay: `${i * 45}ms` }}
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="mt-auto flex flex-col gap-2 border-t border-line pt-4">
              <Link to="/wishlist" onClick={() => setMenuOpen(false)}>
                <Button variant="outline" className="w-full">
                  <Heart size={16} /> Wishlist
                </Button>
              </Link>
              <Link to="/orders" onClick={() => setMenuOpen(false)}>
                <Button variant="outline" className="w-full">
                  <Package size={16} /> My Orders
                </Button>
              </Link>
              {token ? (
                <button type="button" onClick={logout} className="w-full">
                  <Button variant="subtle" className="w-full">
                    <User size={16} /> Logout
                  </Button>
                </button>
              ) : (
                <Link to="/login" onClick={() => setMenuOpen(false)}>
                  <Button className="w-full">
                    <User size={16} /> Login
                  </Button>
                </Link>
              )}
            </div>
          </aside>
        </div>
      ) : null}

      {searchOpen ? (
        <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]">
          <div
            className="absolute inset-0 animate-fade bg-ink/50 backdrop-blur-sm"
            onClick={() => setSearchOpen(false)}
          />
          <div className="relative w-full max-w-xl animate-pop overflow-hidden rounded-3xl border border-line bg-white shadow-2xl">
            <div className="flex items-center gap-3 border-b border-line px-5">
              <Search size={18} className="text-neutral-400" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for products, brands, styles…"
                className="h-14 w-full bg-transparent text-base outline-none placeholder:text-neutral-400"
              />
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full hover:bg-mist"
              >
                <X size={16} />
              </button>
            </div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {searchResults.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-neutral-500">
                  {query ? "No matches found" : "Start typing to search products"}
                </p>
              ) : (
                searchResults.map((item) => (
                  <Link
                    key={item.id}
                    to={`/product/${item.id}`}
                    onClick={() => {
                      setSearchOpen(false);
                      setQuery("");
                    }}
                    className="flex items-center gap-3 rounded-2xl p-2.5 transition-colors hover:bg-mist"
                  >
                    <img
                      src={optimizeImage(item.image, 120)}
                      alt={item.name}
                      loading="lazy"
                      className="h-12 w-12 rounded-xl object-cover"
                    />
                    <span className="flex-1 truncate text-sm font-medium text-ink">
                      {item.name}
                    </span>
                    <span className="hidden text-[11px] font-semibold uppercase tracking-wide text-neutral-400 sm:block">
                      {item.category}
                    </span>
                    <span className="text-sm font-semibold text-ink">
                      {currency(item.discountPrice)}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {cartOpen ? (
        <div className="fixed inset-0 z-[70] flex justify-end">
          <div
            className="absolute inset-0 animate-fade bg-ink/50 backdrop-blur-sm"
            onClick={() => setCartOpen(false)}
          />
          <aside className="relative flex h-full w-[92%] max-w-md animate-rise flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold">
                Your Bag{" "}
                <span className="text-sm font-normal text-neutral-500">
                  ({cartCount})
                </span>
              </h2>
              <button
                type="button"
                aria-label="Close cart"
                onClick={() => setCartOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-mist"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {cartDetails.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                  <ShoppingBag size={34} className="text-neutral-300" />
                  <p className="font-display text-lg font-semibold">
                    Your bag is empty
                  </p>
                  <p className="text-sm text-neutral-500">
                    Add some pieces to get started.
                  </p>
                  <Button
                    variant="outline"
                    className="mt-2"
                    onClick={() => {
                      setCartOpen(false);
                      go("/shop");
                    }}
                  >
                    Browse products
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {cartDetails.map(({ product, qty }) => (
                    <div
                      key={product.id}
                      className="flex gap-3 rounded-2xl border border-line p-3"
                    >
                      <img
                        src={optimizeImage(product.image, 160)}
                        alt={product.name}
                        loading="lazy"
                        className="h-20 w-16 rounded-xl object-cover"
                      />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <p className="truncate text-sm font-semibold text-ink">
                          {product.name}
                        </p>
                        <p className="mt-0.5 text-sm text-neutral-500">
                          {currency(product.discountPrice)}
                        </p>
                        <div className="mt-auto flex items-center justify-between">
                          <div className="flex items-center rounded-full border border-line">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              disabled={qty <= 1}
                              onClick={() => setQuantity(product.id, qty - 1)}
                              className="h-7 w-7 text-sm transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              −
                            </button>
                            <span className="w-7 text-center text-sm font-semibold">
                              {qty}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              disabled={qty >= MAX_QUANTITY}
                              onClick={() => setQuantity(product.id, qty + 1)}
                              className="h-7 w-7 text-sm transition-colors hover:bg-mist disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                          <span className="font-display text-sm font-bold">
                            {currency(product.discountPrice * qty)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cartDetails.length > 0 ? (
              <div className="border-t border-line p-5">
                <div className="flex items-center justify-between text-sm text-neutral-500">
                  <span>Subtotal</span>
                  <span className="font-display text-lg font-bold text-ink">
                    {currency(subtotal)}
                  </span>
                </div>
                <Button
                  className="mt-4 w-full"
                  size="lg"
                  onClick={() => {
                    setCartOpen(false);
                    go("/checkout");
                  }}
                >
                  Checkout
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    go("/cart");
                  }}
                  className="mt-2 w-full py-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
                >
                  View full bag
                </button>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </>
  );
};

export default Navbar;
