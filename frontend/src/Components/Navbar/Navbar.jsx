import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Clock,
  Heart,
  Home,
  LayoutGrid,
  LoaderCircle,
  Menu,
  Package,
  Search,
  ShoppingBag,
  TrendingUp,
  Truck,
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
import ThemeToggle from "../UI/ThemeToggle";
import Highlight from "../Search/Highlight";
import { optimizeImage } from "../../lib/image";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { getSearchSuggestions } from "../../lib/api";
import {
  addRecentSearch,
  clearRecentSearches,
  readRecentSearches,
} from "../../lib/recentSearches";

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
    <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink font-display text-lg font-bold text-on-ink">
      S
    </span>
    <span className="hidden font-display text-xl font-bold tracking-tight min-[360px]:block sm:text-2xl">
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
    user,
  } = useShop();

  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountButtonRef = useRef(null);
  const accountMenuRef = useRef(null);
  const [recentSearches, setRecentSearches] = useState([]);
  const [popularSearches, setPopularSearches] = useState([]);
  const [suggestProducts, setSuggestProducts] = useState([]);
  const [suggestTerms, setSuggestTerms] = useState([]);
  const [suggestLoading, setSuggestLoading] = useState(false);

  const debouncedQuery = useDebouncedValue(query, 220);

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

  // Popular terms and the local history power the empty search panel.
  useEffect(() => {
    if (!searchOpen) return;
    setRecentSearches(readRecentSearches());
    let active = true;
    getSearchSuggestions("")
      .then((res) => {
        if (active) {
          setPopularSearches(
            Array.isArray(res?.suggestions) ? res.suggestions : [],
          );
        }
      })
      .catch(() => {
        if (active) setPopularSearches([]);
      });
    return () => {
      active = false;
    };
  }, [searchOpen]);

  useEffect(() => {
    const sync = () => setRecentSearches(readRecentSearches());
    window.addEventListener("recent-searches-change", sync);
    return () => window.removeEventListener("recent-searches-change", sync);
  }, []);

  // Debounced autocomplete: products plus term suggestions.
  useEffect(() => {
    if (!searchOpen) return undefined;
    const term = debouncedQuery.trim();
    if (!term) {
      setSuggestProducts([]);
      setSuggestTerms([]);
      setSuggestLoading(false);
      return undefined;
    }

    let active = true;
    setSuggestLoading(true);
    getSearchSuggestions(term)
      .then((res) => {
        if (!active) return;
        setSuggestProducts(Array.isArray(res?.products) ? res.products : []);
        setSuggestTerms(Array.isArray(res?.suggestions) ? res.suggestions : []);
      })
      .catch(() => {
        if (!active) return;
        setSuggestProducts([]);
        setSuggestTerms([]);
      })
      .finally(() => {
        if (active) setSuggestLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, searchOpen]);

  const submitSearch = (value) => {
    const term = String(value ?? query).replace(/\s+/g, " ").trim().slice(0, 80);
    if (!term) return;
    addRecentSearch(term);
    setSearchOpen(false);
    setQuery("");
    navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    submitSearch();
  };

  useEffect(() => {
    if (!accountOpen) return;
    const onPointer = (e) => {
      if (!e.target.closest("[data-account-menu]")) setAccountOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
    };
    document.addEventListener("click", onPointer);
    document.addEventListener("keydown", onKeyDown);
    // Move focus into the menu once it opens so keyboard users can navigate it.
    accountMenuRef.current?.querySelector("a, button")?.focus();
    return () => {
      document.removeEventListener("click", onPointer);
      document.removeEventListener("keydown", onKeyDown);
    };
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
      <div className="hidden overflow-hidden bg-panel py-2 text-white md:block">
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
        className={`sticky top-0 z-50 border-b bg-surface/85 backdrop-blur-xl transition-all duration-300 ${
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
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink transition-colors hover:bg-mist lg:hidden"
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
                    isActive ? "text-ink" : "text-muted hover:text-ink"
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

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              aria-label="Search"
              onClick={() => setSearchOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-mist"
            >
              <Search size={19} />
            </button>

            <ThemeToggle className="hidden sm:grid" />

            <Link
              to="/wishlist"
              aria-label="Wishlist"
              className="relative hidden h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-mist sm:grid"
            >
              <Heart size={19} />
              {wishlist.length ? (
                <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-solid px-1 text-[10px] font-bold text-white">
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
                ref={accountButtonRef}
                type="button"
                id="account-menu-button"
                aria-label="Account"
                aria-haspopup="menu"
                aria-controls="account-menu"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((v) => !v)}
                className="grid h-9 w-9 place-items-center rounded-full text-ink transition-colors hover:bg-mist"
              >
                <User size={19} />
              </button>
              {accountOpen ? (
                <div
                  ref={accountMenuRef}
                  id="account-menu"
                  role="menu"
                  aria-labelledby="account-menu-button"
                  className="absolute right-0 top-11 z-50 w-48 animate-pop overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-xl"
                >
                  {token ? (
                    <>
                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-mist"
                      >
                        My Profile
                      </Link>
                      <Link
                        to="/orders"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-mist"
                      >
                        My Orders
                      </Link>
                      <Link
                        to="/wishlist"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-mist"
                      >
                        Wishlist
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={logout}
                        className="block w-full rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-500/10"
                      >
                        Logout
                      </button>
                    </>
                  ) : (
                    <>
                      <Link
                        to="/login"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-mist"
                      >
                        Login
                      </Link>
                      <Link
                        to="/signup"
                        role="menuitem"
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
              className="relative grid h-9 w-9 place-items-center rounded-full bg-ink text-on-ink transition-transform hover:scale-105 active:scale-95"
            >
              <ShoppingBag size={17} />
              {cartCount > 0 ? (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 animate-pop place-items-center rounded-full bg-brand-solid px-1 text-[10px] font-bold text-white">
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
            className="absolute inset-0 animate-fade bg-overlay backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-[82%] max-w-sm flex-col bg-surface p-5 shadow-2xl">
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
              <div className="mb-1 flex items-center justify-between rounded-xl border border-line px-3 py-2">
                <span className="text-sm font-medium text-ink">Appearance</span>
                <ThemeToggle />
              </div>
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
                <>
                  <Link to="/profile" onClick={() => setMenuOpen(false)}>
                    <Button variant="outline" className="w-full">
                      <User size={16} /> My Profile
                    </Button>
                  </Link>
                  <button type="button" onClick={logout} className="w-full">
                    <Button variant="subtle" className="w-full">
                      <User size={16} /> Logout
                    </Button>
                  </button>
                </>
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
        <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[10vh] sm:pt-[12vh]">
          <div
            className="absolute inset-0 animate-fade bg-overlay backdrop-blur-sm"
            onClick={() => setSearchOpen(false)}
          />
          <div className="relative flex max-h-[80vh] w-full max-w-xl animate-pop flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl">
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-3 border-b border-line px-5"
            >
              <Search size={18} className="shrink-0 text-faint" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for products, styles…"
                aria-label="Search products"
                className="h-14 w-full bg-transparent text-base outline-none placeholder:text-faint"
              />
              <button
                type="submit"
                aria-label="Search all products"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-on-ink transition-colors hover:bg-ink-soft"
              >
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-mist"
              >
                <X size={16} />
              </button>
            </form>

            <div
              className="min-h-0 flex-1 overflow-y-auto p-2"
              aria-live="polite"
            >
              {!query.trim() ? (
                <>
                  {recentSearches.length ? (
                    <section className="pb-2">
                      <div className="flex items-center justify-between px-3 pb-1 pt-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">
                          Recent searches
                        </p>
                        <button
                          type="button"
                          onClick={() => setRecentSearches(clearRecentSearches())}
                          className="text-[11px] font-semibold text-brand-text hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => submitSearch(term)}
                          className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm text-ink transition-colors hover:bg-mist"
                        >
                          <Clock size={15} className="shrink-0 text-faint" />
                          <span className="flex-1 truncate">{term}</span>
                          <ArrowRight size={14} className="shrink-0 text-faint" />
                        </button>
                      ))}
                    </section>
                  ) : null}

                  {popularSearches.length ? (
                    <section className="px-3 pb-3 pt-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">
                        Popular right now
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {popularSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => submitSearch(term)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink"
                          >
                            <TrendingUp size={12} className="text-brand-text" />
                            {term}
                          </button>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  <p className="px-3 py-4 text-center text-sm text-muted">
                    Start typing to search products
                  </p>
                </>
              ) : (
                <>
                  {suggestLoading ? (
                    <p className="flex items-center justify-center gap-2 px-3 py-5 text-sm text-muted">
                      <LoaderCircle size={16} className="animate-spin" />
                      Searching…
                    </p>
                  ) : null}

                  {suggestTerms.length ? (
                    <section className="pb-1">
                      {suggestTerms.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => submitSearch(term)}
                          className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-mist"
                        >
                          <Search size={14} className="shrink-0 text-faint" />
                          <Highlight
                            text={term}
                            query={query}
                            className="flex-1 truncate"
                          />
                          <ArrowRight size={13} className="shrink-0 text-faint" />
                        </button>
                      ))}
                    </section>
                  ) : null}

                  {suggestProducts.length ? (
                    <section className="border-t border-line pt-1">
                      <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-faint">
                        Products
                      </p>
                      {suggestProducts.map((item) => (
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
                            alt=""
                            loading="lazy"
                            className="h-12 w-12 shrink-0 rounded-xl object-cover"
                          />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                            <Highlight text={item.name} query={query} />
                          </span>
                          <span className="hidden text-[11px] font-semibold uppercase tracking-wide text-faint sm:block">
                            {item.category}
                          </span>
                          <span className="text-sm font-semibold text-ink">
                            {currency(item.discountPrice)}
                          </span>
                        </Link>
                      ))}
                    </section>
                  ) : null}

                  {!suggestLoading &&
                  !suggestProducts.length &&
                  !suggestTerms.length ? (
                    <div className="px-3 py-6 text-center">
                      <p className="text-sm font-medium text-ink">
                        No matches found
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Try a different spelling, or search the full catalogue.
                      </p>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => submitSearch()}
                    className="mt-1 flex w-full items-center justify-between gap-2 rounded-2xl bg-mist px-3 py-2.5 text-left text-sm font-semibold text-ink transition-colors hover:bg-line"
                  >
                    <span className="truncate">
                      View all results for “{query.trim()}”
                    </span>
                    <ArrowRight size={15} className="shrink-0" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {cartOpen ? (
        <div className="fixed inset-0 z-[70] flex justify-end">
          <div
            className="absolute inset-0 animate-fade bg-overlay backdrop-blur-sm"
            onClick={() => setCartOpen(false)}
          />
          <aside className="relative flex h-full w-[92%] max-w-md animate-rise flex-col bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-lg font-semibold">
                Your Bag{" "}
                <span className="text-sm font-normal text-muted">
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
                  <ShoppingBag size={34} className="text-faint" />
                  <p className="font-display text-lg font-semibold">
                    Your bag is empty
                  </p>
                  <p className="text-sm text-muted">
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
                        <p className="mt-0.5 text-sm text-muted">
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
                {subtotal < FREE_SHIPPING_THRESHOLD ? (
                  <div className="mb-4 rounded-2xl bg-mist p-3">
                    <p className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
                      <span>
                        Add{" "}
                        <span className="font-semibold text-ink">
                          {currency(FREE_SHIPPING_THRESHOLD - subtotal)}
                        </span>{" "}
                        for free shipping
                      </span>
                      <Truck size={14} className="shrink-0 text-brand-text" />
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                      <span
                        className="block h-full rounded-full bg-brand transition-all duration-500"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="mb-4 flex items-center gap-2 rounded-2xl bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-600">
                    <Truck size={14} /> Free shipping unlocked
                  </p>
                )}
                <div className="flex items-center justify-between text-sm text-muted">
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

      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <div className="grid grid-cols-5">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${
                isActive ? "text-ink" : "text-faint"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Home size={19} className={isActive ? "text-brand-text" : ""} />
                Home
              </>
            )}
          </NavLink>
          <NavLink
            to="/shop"
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${
                isActive ? "text-ink" : "text-faint"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <LayoutGrid size={19} className={isActive ? "text-brand-text" : ""} />
                Shop
              </>
            )}
          </NavLink>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold text-faint transition-colors hover:text-ink"
          >
            <Search size={19} />
            Search
          </button>
          <NavLink
            to="/wishlist"
            className={({ isActive }) =>
              `relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${
                isActive ? "text-ink" : "text-faint"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className="relative">
                  <Heart size={19} className={isActive ? "text-brand-text" : ""} />
                  {wishlist.length ? (
                    <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-solid px-1 text-[9px] font-bold text-white">
                      {wishlist.length}
                    </span>
                  ) : null}
                </span>
                Saved
              </>
            )}
          </NavLink>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold text-faint transition-colors hover:text-ink"
          >
            <span className="relative">
              <ShoppingBag size={19} />
              {cartCount > 0 ? (
                <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-solid px-1 text-[9px] font-bold text-white">
                  {cartCount}
                </span>
              ) : null}
            </span>
            Bag
          </button>
        </div>
      </nav>
    </>
  );
};

export default Navbar;
