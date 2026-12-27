import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  GitCompareArrows,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { getProduct } from "../lib/api";
import {
  categorySlug,
  currency,
  discountPercent,
  FREE_SHIPPING_THRESHOLD,
  MAX_QUANTITY,
  SHIPPING_FEE,
} from "../lib/format";
import { useShop } from "../Context/ShopState";
import { Badge, Container, Rating, Skeleton } from "../Components/UI/Primitives";
import ProductCard from "../Components/ProductCard/ProductCard";
import ProductExperience from "../Components/Product3D/ProductExperience";
import ProductReviews from "../Components/Reviews/ProductReviews";
import { optimizeImage, srcSet } from "../lib/image";
import { usePageMeta } from "../hooks/usePageMeta";

const PERKS = [
  {
    Icon: Truck,
    title: "Free shipping",
    text: `On orders over ${currency(FREE_SHIPPING_THRESHOLD)}`,
  },
  { Icon: ShieldCheck, title: "7-day returns", text: "On unworn items with tags" },
  { Icon: Check, title: "Secure checkout", text: "Cards, UPI and cash on delivery" },
];

export const Product = () => {
  const { productId } = useParams();
  const {
    addToCart,
    setCartOpen,
    wishlist,
    toggleWishlist,
    products,
    compare,
    compareLimit,
    toggleCompare,
  } = useShop();

<<<<<<< HEAD
  const fetchProduct = async () => {
    try {
      setLoading(true);
      const res = await axios.get(
        import.meta.env.VITE_API_URL + `/clothes/${productId}`,
      );
      setProduct(res.data.data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };
=======
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useState("description");

  usePageMeta({
    title: product ? product.name : "Product",
    description:
      product?.description ||
      "Discover this piece at Shopper — free shipping over ₹999 and easy 7-day returns.",
  });
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setQty(1);
    getProduct(productId)
      .then((data) => {
        if (active) setProduct(data);
      })
      .catch(() => {
        if (active) setError("Product not found");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  const related = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => p.id !== product.id && p.category === product.category)
      .slice(0, 4);
  }, [products, product]);

  const handleReviewSummary = useCallback((summary) => {
    setProduct((prev) =>
      prev
        ? {
            ...prev,
            rating: summary.rating,
            reviewCount: summary.reviewCount,
          }
        : prev,
    );
  }, []);

  if (loading) {
    return (
      <Container className="py-12">
        <div className="grid gap-10 lg:grid-cols-2">
          <Skeleton className="aspect-[4/5] w-full rounded-3xl" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </Container>
    );
  }

  if (error || !product) {
    return (
      <Container className="py-24 text-center">
        <h1 className="font-display text-2xl font-semibold">
          {error || "Product not found"}
        </h1>
        <Link
          to="/shop"
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-text"
        >
          <ArrowLeft size={16} /> Back to shop
        </Link>
      </Container>
    );
  }

  const off = discountPercent(product.price, product.discountPrice);
  const wished = wishlist.includes(product.id);
  const comparing = compare.includes(product.id);
  const compareFull = !comparing && compare.length >= compareLimit;

  const handleAdd = () => {
    addToCart(product.id, qty);
    toast.success(`${product.name} added to bag`);
    setCartOpen(true);
  };

  const handleCompare = () => {
    const status = toggleCompare(product.id);
    if (status === "added") toast.success("Added to compare");
    else if (status === "removed") toast("Removed from compare", { icon: "🧺" });
    else toast.error(`You can compare up to ${compareLimit} products`);
  };

  return (
    <div>
      <Container className="pt-6">
        <nav className="flex items-center gap-1.5 text-xs text-muted">
          <Link to="/" className="hover:text-ink">
            Home
          </Link>
          <ChevronRight size={12} />
          <Link
            to={`/category/${categorySlug(product.category) || "mens"}`}
            className="hover:text-ink"
          >
            {product.category}
          </Link>
          <ChevronRight size={12} />
          <span className="truncate text-ink">{product.name}</span>
        </nav>
      </Container>

      <Container className="py-8 sm:py-12">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="animate-rise">
            <ProductExperience
              product={product}
              renderPhoto={() => (
                <div className="relative overflow-hidden rounded-3xl bg-mist">
                  <img
                    src={optimizeImage(product.image, 900)}
                    srcSet={srcSet(product.image, [600, 900, 1200])}
                    alt={product.name}
                    width={800}
                    height={1000}
                    className="aspect-[4/5] w-full object-cover"
                  />
                  {off > 0 ? (
                    <div className="absolute left-4 top-4">
                      <Badge tone="brand">{off}% off</Badge>
                    </div>
                  ) : null}
                </div>
              )}
            />
          </div>

          <div className="animate-rise [animation-delay:120ms]">
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone="soft">{product.category}</Badge>
              {Number(product.rating) > 0 ? (
                <Rating
                  value={Number(product.rating)}
                  count={Number(product.reviewCount ?? 0) || undefined}
                />
              ) : null}
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <span className="font-display text-3xl font-bold text-ink">
                {currency(product.discountPrice)}
              </span>
              {off > 0 ? (
                <>
                  <span className="text-lg text-faint line-through">
                    {currency(product.price)}
                  </span>
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Save {currency(product.price - product.discountPrice)}
                  </span>
                </>
              ) : null}
            </div>

            <p className="mt-5 text-sm leading-relaxed text-muted sm:text-base">
              {product.description}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div className="flex h-12 items-center rounded-full border border-line">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="grid h-12 w-12 place-items-center rounded-l-full transition-colors hover:bg-mist"
                >
                  <Minus size={16} />
                </button>
                <span className="w-9 text-center font-display text-base font-semibold">
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQty((q) => Math.min(MAX_QUANTITY, q + 1))}
                  className="grid h-12 w-12 place-items-center rounded-r-full transition-colors hover:bg-mist"
                >
                  <Plus size={16} />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAdd}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-on-ink transition-all duration-200 hover:bg-ink-soft active:scale-[0.97] sm:flex-none"
              >
                <ShoppingBag size={16} />
                Add to bag
              </button>

              <button
                type="button"
                aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
                onClick={() => toggleWishlist(product.id)}
                className={`grid h-12 w-12 place-items-center rounded-full border transition-all active:scale-95 ${
                  wished
                    ? "border-brand-solid bg-brand-solid text-white"
                    : "border-line text-ink hover:border-ink"
                }`}
              >
                <Heart size={18} className={wished ? "fill-current" : ""} />
              </button>

              <button
                type="button"
                aria-label={comparing ? "Remove from compare" : "Add to compare"}
                aria-pressed={comparing}
                disabled={compareFull}
                onClick={handleCompare}
                title={compareFull ? "Compare list is full" : "Compare"}
                className={`grid h-12 w-12 place-items-center rounded-full border transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                  comparing
                    ? "border-ink bg-ink text-on-ink"
                    : "border-line text-ink hover:border-ink"
                }`}
              >
                <GitCompareArrows size={18} />
              </button>
            </div>

            <div className="mt-8 grid gap-3 border-t border-line pt-6 sm:grid-cols-3">
              {PERKS.map(({ Icon, title, text }) => (
                <div key={title} className="flex items-start gap-2.5">
                  <Icon size={18} className="mt-0.5 shrink-0 text-brand-text" />
                  <div>
                    <p className="text-sm font-semibold text-ink">{title}</p>
                    <p className="text-xs text-muted">{text}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-8">
              <div className="flex gap-1 border-b border-line">
                {["description", "shipping", "returns"].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`relative px-4 py-3 text-sm font-medium capitalize transition-colors ${
                      tab === key
                        ? "text-ink"
                        : "text-faint hover:text-ink"
                    }`}
                  >
                    {key}
                    {tab === key ? (
                      <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand" />
                    ) : null}
                  </button>
                ))}
              </div>
              <p className="pt-4 text-sm leading-relaxed text-muted">
                {tab === "description"
                  ? product.description
                  : tab === "shipping"
                    ? `Orders are dispatched within 24 hours. Free shipping on orders over ${currency(FREE_SHIPPING_THRESHOLD)}, otherwise a flat ${currency(SHIPPING_FEE)} applies. Delivery typically takes 2–4 business days.`
                    : "Not quite right? Return it within 7 days of delivery for a free exchange or full refund. Items must be unused with tags attached."}
              </p>
            </div>
          </div>
        </div>
      </Container>

      <ProductReviews
        productId={product.id}
        onSummaryChange={handleReviewSummary}
      />

      {related.length ? (
        <Container className="pb-16">
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            You may also like
          </h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {related.map((item, i) => (
              <ProductCard key={item.id} product={item} index={i} />
            ))}
          </div>
        </Container>
      ) : null}
    </div>
  );
};
