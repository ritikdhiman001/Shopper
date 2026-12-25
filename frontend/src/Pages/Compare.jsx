import { useMemo } from "react";
import { Link } from "react-router-dom";
import { GitCompareArrows, ShoppingBag, Trash2, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { useShop } from "../Context/ShopState";
import {
  Badge,
  Button,
  Container,
  EmptyState,
  Rating,
  Skeleton,
} from "../Components/UI/Primitives";
import {
  currency,
  discountPercent,
  FREE_SHIPPING_THRESHOLD,
} from "../lib/format";
import { optimizeImage } from "../lib/image";
import { bestIndexes, bestValueId } from "../lib/compare";
import { usePageMeta } from "../hooks/usePageMeta";

/** Honest, price-derived band shown when the catalogue has no size/colour data. */
const priceBand = (value) => {
  const price = Number(value);
  if (!Number.isFinite(price) || price <= 0) return "—";
  if (price < 500) return "Budget";
  if (price < 1500) return "Everyday";
  if (price < 3000) return "Premium";
  return "Luxury";
};

const Compare = () => {
  usePageMeta({
    title: "Compare products",
    description:
      "See prices, discounts, ratings and details side by side to pick the best value at Shopper.",
  });

  const { compare, products, productsLoading, removeCompare, clearCompare, addToCart } =
    useShop();

  const items = useMemo(
    () =>
      compare
        .map((id) => products.find((p) => String(p.id) === String(id)))
        .filter(Boolean),
    [compare, products],
  );

  const winnerId = useMemo(() => bestValueId(items), [items]);

  const rows = useMemo(() => {
    const build = (label, getValue, getNode, direction) => {
      const raw = items.map((p) => getValue(p));
      const differs =
        raw.length > 1 && new Set(raw.map((v) => String(v))).size > 1;
      return {
        label,
        differs,
        getNode,
        best: differs ? new Set(bestIndexes(raw, direction)) : new Set(),
      };
    };

    return [
      build(
        "Price",
        (p) => Number(p.discountPrice) || 0,
        (p) => (
          <span className="font-display text-lg font-bold text-ink">
            {currency(p.discountPrice)}
          </span>
        ),
        "min",
      ),
      build(
        "Discount",
        (p) => discountPercent(p.price, p.discountPrice),
        (p) => {
          const off = discountPercent(p.price, p.discountPrice);
          return off > 0 ? (
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {off}% off
            </span>
          ) : (
            <span className="text-faint">No discount</span>
          );
        },
        "max",
      ),
      build("Category", (p) => String(p.category || ""), (p) => p.category || "—"),
      build(
        "Customer rating",
        (p) => Number(p.rating) || 0,
        (p) =>
          Number(p.rating) > 0 ? (
            <Rating value={Number(p.rating)} count={Number(p.reviewCount) || undefined} />
          ) : (
            <span className="text-faint">No reviews yet</span>
          ),
        "max",
      ),
      build(
        "Reviews",
        (p) => Number(p.reviewCount) || 0,
        (p) => {
          const count = Number(p.reviewCount) || 0;
          return count ? `${count} review${count === 1 ? "" : "s"}` : "Be the first";
        },
        "max",
      ),
      build("Price band", (p) => priceBand(p.price), (p) => priceBand(p.price)),
      build(
        "Shipping",
        () => FREE_SHIPPING_THRESHOLD,
        () => `Free over ${currency(FREE_SHIPPING_THRESHOLD)}`,
      ),
    ];
  }, [items]);

  const handleAdd = (product) => {
    addToCart(product.id);
    toast.success(`${product.name} added to bag`);
  };

  if (productsLoading && compare.length && !items.length) {
    return (
      <Container className="py-12 sm:py-16">
        <Skeleton className="h-9 w-56" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-72 w-full rounded-3xl" />
          ))}
        </div>
      </Container>
    );
  }

  if (!items.length) {
    return (
      <Container className="py-16">
        <h1 className="sr-only">Compare products</h1>
        <EmptyState
          icon={<GitCompareArrows size={34} className="text-faint" />}
          title="Nothing to compare yet"
          headingLevel={2}
          description="Add two to four products using the compare button on any product to see them side by side."
          action={
            <Link to="/shop" className="mt-3">
              <Button>Browse products</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  return (
    <Container className="py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Compare
          </h1>
          <p className="mt-2 text-sm text-muted">
            {items.length} product{items.length === 1 ? "" : "s"} side by side
            {items.length < 2 ? " — add another to see the differences" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/shop">
            <Button variant="outline" size="sm">
              Add more
            </Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={clearCompare}>
            <Trash2 size={15} /> Clear all
          </Button>
        </div>
      </div>

      <div className="mt-8 overflow-x-auto rounded-3xl border border-line bg-surface">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-28 min-w-28 border-b border-line bg-surface p-3 text-left align-bottom sm:w-40 sm:p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-faint">
                  Product
                </span>
              </th>
              {items.map((product) => {
                const isWinner = product.id === winnerId && items.length > 1;
                return (
                  <th
                    key={product.id}
                    className={`min-w-[190px] border-b border-l border-line p-3 align-top sm:min-w-[220px] sm:p-4 ${
                      isWinner ? "bg-emerald-500/[0.06]" : ""
                    }`}
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/product/${product.id}`}
                          className="relative block aspect-[4/5] w-16 shrink-0 overflow-hidden rounded-xl bg-mist sm:w-20"
                        >
                          <img
                            src={optimizeImage(product.image, 200)}
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeCompare(product.id)}
                          aria-label={`Remove ${product.name} from compare`}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
                        >
                          <X size={16} />
                        </button>
                      </div>
                      <Link
                        to={`/product/${product.id}`}
                        className="line-clamp-2 font-display text-sm font-semibold leading-snug text-ink hover:text-brand-text"
                      >
                        {product.name}
                      </Link>
                      {isWinner ? (
                        <Badge tone="success">Best value</Badge>
                      ) : null}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.label}
                className={row.differs ? "border-b border-line/70" : "border-b border-line/40"}
              >
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface p-3 text-left align-top sm:p-4"
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                    {row.label}
                    {row.differs ? (
                      <span
                        className="inline-block h-1.5 w-1.5 rounded-full bg-brand"
                        aria-label="differs"
                        title="This varies between products"
                      />
                    ) : null}
                  </span>
                </th>
                {items.map((product, index) => (
                  <td
                    key={product.id}
                    className={`border-l border-line/70 p-3 align-top sm:p-4 ${
                      row.best.has(index)
                        ? "bg-emerald-500/[0.06] font-medium text-ink"
                        : "text-ink"
                    }`}
                  >
                    {row.getNode(product)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" className="sticky left-0 z-10 bg-surface p-3 sm:p-4" />
              {items.map((product) => (
                <td
                  key={product.id}
                  className="border-l border-line/70 p-3 align-top sm:p-4"
                >
                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    onClick={() => handleAdd(product)}
                  >
                    <ShoppingBag size={15} /> Add to bag
                  </Button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <section className="mt-10">
        <h2 className="font-display text-xl font-semibold tracking-tight">Details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((product) => (
            <div
              key={product.id}
              className="rounded-2xl border border-line bg-surface p-4"
            >
              <p className="font-display text-sm font-semibold text-ink">
                {product.name}
              </p>
              <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-muted">
                {product.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </Container>
  );
};

export default Compare;
