import { useEffect, useMemo, useState } from "react";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import ProductCard from "../ProductCard/ProductCard";
import { Container, EmptyState, Skeleton } from "../UI/Primitives";
import Collapse from "../UI/Collapse";
import Select from "../UI/Select";
import { useReveal } from "../../hooks/useReveal";
import { CATEGORY_LABELS } from "../../lib/format";

const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "discount", label: "Biggest Discount" },
];

const RAIL_COLUMNS =
  "grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4";

const ProductRail = ({
  items = [],
  loading = false,
  skeletonCount = 4,
  columns = RAIL_COLUMNS,
}) => {
  const ref = useReveal();
  return (
    <div ref={ref} className={`reveal grid ${columns}`}>
      {loading
        ? Array.from({ length: skeletonCount }).map((_, i) => (
            <div key={i} className="flex flex-col gap-3">
              <Skeleton className="aspect-[4/5] w-full" />
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))
        : items.map((item, i) => (
            <ProductCard key={item.id} product={item} index={i} />
          ))}
    </div>
  );
};

const ProductGrid = ({
  items = [],
  loading = false,
  error = null,
  title = "Products",
  subtitle,
  eyebrow,
  showFilters = false,
  emptyAction,
  lockedCategory = null,
  initialCategory = null,
}) => {
  const [sort, setSort] = useState("newest");
  const [category, setCategory] = useState(
    initialCategory || lockedCategory || "ALL",
  );
  const [maxPrice, setMaxPrice] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const headRef = useReveal();
  const gridRef = useReveal();

  // `items` is the authoritative list for this grid. Falling back to the
  // global catalogue here would make the empty state unreachable and would
  // contradict the product count shown in the page header.
  const pool = items;

  const { priceFloor, priceCeiling } = useMemo(() => {
    const prices = pool
      .map((p) => Number(p.discountPrice) || 0)
      .filter((value) => value > 0);
    if (!prices.length) return { priceFloor: 0, priceCeiling: 100 };
    return {
      priceFloor: Math.floor(Math.min(...prices)),
      priceCeiling: Math.ceil(Math.max(...prices)),
    };
  }, [pool]);

  // Keep the shopper's price filter when the catalogue changes. Only clamp it
  // when the new ceiling falls below the current selection, otherwise widening
  // the catalogue would silently discard the filter they set.
  useEffect(() => {
    setMaxPrice((prev) =>
      prev == null || prev > priceCeiling ? priceCeiling : prev,
    );
  }, [priceCeiling]);

  const effectiveMaxPrice = maxPrice == null ? priceCeiling : maxPrice;

  useEffect(() => {
    setCategory(initialCategory || lockedCategory || "ALL");
  }, [initialCategory, lockedCategory]);

  const locked = lockedCategory ? String(lockedCategory).toUpperCase() : null;
  const selected = String(category).toUpperCase();

  const categories = useMemo(() => {
    if (locked) return [locked];
    const set = new Set(
      pool.map((p) => String(p.category || "").toUpperCase()).filter(Boolean),
    );
    return ["ALL", ...set];
  }, [pool, locked]);

  const visible = useMemo(() => {
    let list = pool.filter((p) => {
      const productCategory = String(p.category || "").toUpperCase();
      if (locked && productCategory !== locked) return false;
      if (selected !== "ALL" && productCategory !== selected) return false;
      if (effectiveMaxPrice && Number(p.discountPrice) > effectiveMaxPrice) return false;
      return true;
    });

    list = [...list];
    if (sort === "price-asc") {
      list.sort((a, b) => a.discountPrice - b.discountPrice);
    } else if (sort === "price-desc") {
      list.sort((a, b) => b.discountPrice - a.discountPrice);
    } else if (sort === "discount") {
      list.sort(
        (a, b) =>
          (b.price - b.discountPrice) / b.price -
          (a.price - a.discountPrice) / a.price,
      );
    } else {
      list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
    return list;
  }, [pool, sort, selected, effectiveMaxPrice, locked]);

  return (
    <Container className="py-12 sm:py-16">
      <div ref={headRef} className="reveal">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {eyebrow ? (
              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
                {eyebrow}
              </span>
            ) : null}
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-2 text-sm text-muted">{subtitle}</p>
            ) : null}
          </div>

          {showFilters ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-medium text-ink transition-colors hover:border-ink lg:hidden"
              >
                <SlidersHorizontal size={15} />
                Filters
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className={`transition-transform duration-200 motion-reduce:transition-none ${
                    filtersOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              <Select
                value={sort}
                onChange={(next) => setSort(next)}
                options={SORTS}
                ariaLabel="Sort products"
                className="w-fit"
                height="h-10"
                buttonClassName="rounded-full px-4 font-medium"
              />
            </div>
          ) : null}
        </div>

        {showFilters ? (
          <div className="mt-5">
            <Collapse
              open={filtersOpen}
              className="lg:grid-rows-[1fr]"
              innerClassName="lg:overflow-visible"
            >
              <div className="flex flex-col gap-4 rounded-2xl border border-line bg-mist/60 p-4 lg:flex-row lg:items-center">
                <div className="flex flex-wrap items-center gap-2">
                  {!locked ? (
                    <button
                      type="button"
                      onClick={() => setCategory("ALL")}
                      className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wide transition-all ${
                        selected === "ALL"
                          ? "bg-ink text-on-ink"
                          : "bg-surface text-ink border border-line hover:border-ink"
                      }`}
                    >
                      All
                    </button>
                  ) : null}
                  {categories.filter((c) => c !== "ALL").map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCategory(c)}
                      className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-wide transition-all ${
                        selected === c || locked === c
                          ? "bg-ink text-on-ink"
                          : "bg-surface text-ink border border-line hover:border-ink"
                      }`}
                    >
                      {CATEGORY_LABELS[c] || c}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 lg:ml-auto">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Max {effectiveMaxPrice}
                  </span>
                  <input
                    type="range"
                    min={priceFloor}
                    max={priceCeiling}
                    step={Math.max(1, Math.round((priceCeiling - priceFloor) / 50))}
                    value={effectiveMaxPrice}
                    onChange={(e) => setMaxPrice(Number(e.target.value))}
                    aria-label="Maximum price"
                    className="w-40 accent-[var(--color-brand)]"
                  />
                  {(selected !== "ALL" || effectiveMaxPrice !== priceCeiling) &&
                  !locked ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCategory("ALL");
                        setMaxPrice(priceCeiling);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-text"
                    >
                      <X size={12} /> Reset
                    </button>
                  ) : null}
                </div>
              </div>
            </Collapse>
          </div>
        ) : null}
      </div>

      <div className="mt-8">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-3">
                <Skeleton className="aspect-[4/5] w-full" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-4 w-1/3" />
              </div>
            ))}
          </div>
        ) : error ? (
          <EmptyState
            title="Could not load products"
            description={error}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No products found"
            description="Try adjusting your filters or browse another category."
            action={emptyAction}
          />
        ) : (
          <div
            ref={gridRef}
            className="reveal grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4"
          >
            {visible.map((item, i) => (
              <ProductCard key={item.id} product={item} index={i} />
            ))}
          </div>
        )}
      </div>
    </Container>
  );
};

export { ProductRail, ProductGrid };
export default ProductGrid;
