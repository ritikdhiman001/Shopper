import { FIELD_FOCUS_RING } from "../lib/fieldStyles";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  LoaderCircle,
  Search as SearchIcon,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import ProductCard from "../Components/ProductCard/ProductCard";
import Highlight from "../Components/Search/Highlight";
import {
  Button,
  Container,
  EmptyState,
  fieldClass,
  Skeleton,
} from "../Components/UI/Primitives";
import Collapse from "../Components/UI/Collapse";
import Select from "../Components/UI/Select";
import { searchProducts } from "../lib/api";
import { addRecentSearch } from "../lib/recentSearches";
import { CATEGORY_LABELS } from "../lib/format";
import { usePageMeta } from "../hooks/usePageMeta";

const SORTS = [
  { value: "relevance", label: "Best match" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "rating", label: "Top rated" },
];

const CATEGORIES = ["MEN", "WOMEN", "KIDS"];
const RATINGS = [4, 3, 2, 1];

const MAX_QUERY = 80;

const parseNumber = (value) => {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
};

const SearchSkeleton = () => (
  <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
    {Array.from({ length: 8 }).map((_, i) => (
      <div key={i} className="flex flex-col gap-3">
        <Skeleton className="aspect-[4/5] w-full" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    ))}
  </div>
);

const FilterChip = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
      active
        ? "bg-ink text-on-ink"
        : "border border-line bg-surface text-ink hover:border-ink"
    }`}
  >
    {children}
  </button>
);

const Search = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const q = (searchParams.get("q") || "").trim().slice(0, MAX_QUERY);
  const category = (searchParams.get("category") || "").toUpperCase();
  const minPrice = parseNumber(searchParams.get("minPrice"));
  const maxPrice = parseNumber(searchParams.get("maxPrice"));
  const rating = parseNumber(searchParams.get("rating"));
  const sort = searchParams.get("sort") || "relevance";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const [term, setTerm] = useState(q);
  const [minDraft, setMinDraft] = useState(
    minPrice == null ? "" : String(minPrice),
  );
  const [maxDraft, setMaxDraft] = useState(
    maxPrice == null ? "" : String(maxPrice),
  );
  const [priceError, setPriceError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [related, setRelated] = useState([]);
  const [didYouMean, setDidYouMean] = useState(null);
  const [fuzzy, setFuzzy] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  usePageMeta({
    title: q ? `Search results for “${q}”` : "Search",
    description: q
      ? `Search results for “${q}” at Shopper — fashion for men, women and kids.`
      : "Search the Shopper catalogue for clothing across men, women and kids.",
  });

  useEffect(() => {
    setTerm(q);
  }, [q]);

  useEffect(() => {
    setMinDraft(minPrice == null ? "" : String(minPrice));
    setMaxDraft(maxPrice == null ? "" : String(maxPrice));
    setPriceError("");
  }, [minPrice, maxPrice]);

  const setParam = useCallback(
    (key, value) => {
      const next = new URLSearchParams(searchParams);
      if (value === "" || value == null) next.delete(key);
      else next.set(key, String(value));
      if (key !== "page") next.delete("page");
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const applySearch = (value) => {
    const text = String(value ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_QUERY);
    if (!text) return;
    addRecentSearch(text);
    setParam("q", text);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    applySearch(term);
  };

  useEffect(() => {
    if (!q) {
      setItems([]);
      setTotal(0);
      setRelated([]);
      setDidYouMean(null);
      setFuzzy(false);
      setHasMore(false);
      setLoading(false);
      setError(null);
      return undefined;
    }

    let active = true;
    if (page === 1) setLoading(true);
    else setLoadingMore(true);
    setError(null);

    searchProducts({
      q,
      category: category || undefined,
      minPrice: minPrice ?? undefined,
      maxPrice: maxPrice ?? undefined,
      rating: rating ?? undefined,
      sort,
      page,
      limit: 12,
    })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        setItems((prev) => {
          if (page === 1) return rows;
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...rows.filter((item) => !seen.has(item.id))];
        });
        setTotal(Number(res?.pagination?.total) || 0);
        setHasMore(Boolean(res?.pagination?.hasMore));
        setRelated(Array.isArray(res?.related) ? res.related : []);
        setDidYouMean(res?.didYouMean || null);
        setFuzzy(Boolean(res?.fuzzy));
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Search is unavailable right now.");
        if (page === 1) {
          setItems([]);
          setTotal(0);
          setHasMore(false);
        }
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setLoadingMore(false);
      });

    return () => {
      active = false;
    };
  }, [q, category, minPrice, maxPrice, rating, sort, page]);

  const activeFilters = useMemo(() => {
    const list = [];
    if (category) list.push(CATEGORY_LABELS[category] || category);
    if (minPrice != null) list.push(`Min ₹${minPrice}`);
    if (maxPrice != null) list.push(`Max ₹${maxPrice}`);
    if (rating != null) list.push(`${rating}★ & up`);
    return list;
  }, [category, minPrice, maxPrice, rating]);

  const applyPrice = (event) => {
    event.preventDefault();
    const nextMin = parseNumber(minDraft);
    const nextMax = parseNumber(maxDraft);
    if (nextMin != null && nextMax != null && nextMin > nextMax) {
      setPriceError("Minimum price cannot be greater than maximum price.");
      return;
    }
    setPriceError("");
    const next = new URLSearchParams(searchParams);
    if (nextMin == null) next.delete("minPrice");
    else next.set("minPrice", String(nextMin));
    if (nextMax == null) next.delete("maxPrice");
    else next.set("maxPrice", String(nextMax));
    next.delete("page");
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    const next = new URLSearchParams(searchParams);
    ["category", "minPrice", "maxPrice", "rating", "sort", "page"].forEach(
      (key) => next.delete(key),
    );
    setSearchParams(next, { replace: true });
  };

  const showEmpty = !loading && !error && q && items.length === 0;

  return (
    <div className="pb-4">
      <div className="border-b border-line bg-mist">
        <Container className="py-8 sm:py-12">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Search
          </span>
          <h1 className="mt-2 break-words font-display text-3xl font-bold tracking-tight sm:text-4xl">
            {q ? (
              <>
                Results for <span className="text-brand-text">“{q}”</span>
              </>
            ) : (
              "Search the catalogue"
            )}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {q
              ? `${total} ${total === 1 ? "piece" : "pieces"} found`
              : "Find styles across men, women and kids."}
          </p>

          <form
            onSubmit={handleSubmit}
            className="mt-5 flex max-w-xl items-center gap-2"
            role="search"
          >
            <div className="relative flex-1">
              <SearchIcon
                size={17}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
              />
              <input
                type="search"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search for products, styles…"
                aria-label="Search products"
                maxLength={MAX_QUERY}
                className={`${fieldClass} pl-11`}
              />
            </div>
            <Button type="submit" className="shrink-0">
              Search
            </Button>
          </form>

          {fuzzy && q ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-xs font-medium text-brand-text">
              <Sparkles size={13} />
              Showing close matches for “{q}”
            </p>
          ) : null}

          {didYouMean ? (
            <p className="mt-3 text-sm text-muted">
              Did you mean{" "}
              <button
                type="button"
                onClick={() => applySearch(didYouMean)}
                className="font-semibold text-brand-text underline-offset-4 hover:underline"
              >
                {didYouMean}
              </button>
              ?
            </p>
          ) : null}
        </Container>
      </div>

      <Container className="py-8">
        {!q ? (
          <div className="mx-auto max-w-2xl py-10 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-mist text-ink">
              <SearchIcon size={24} />
            </div>
            <h2 className="mt-4 font-display text-xl font-semibold text-ink">
              Start with a search
            </h2>
            <p className="mt-2 text-sm text-muted">
              Search by product, colour, category or style — try “linen shirt”
              or “summer dress”.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {["white shirt", "hoodie", "summer dress", "denim", "kids hoodie"].map(
                (suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => applySearch(suggestion)}
                    className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink"
                  >
                    {suggestion}
                  </button>
                ),
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            <aside className="lg:w-64 lg:shrink-0">
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink lg:hidden"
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
                {activeFilters.length ? (
                  <span className="rounded-full bg-brand-solid px-1.5 text-[11px] font-bold text-white">
                    {activeFilters.length}
                  </span>
                ) : null}
              </button>

              <Collapse
                open={filtersOpen}
                className="mt-4 lg:mt-0 lg:grid-rows-[1fr]"
                innerClassName="lg:overflow-visible"
              >
                <div className="space-y-6 rounded-2xl border border-line bg-surface p-4 lg:sticky lg:top-24">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-faint">
                      Filters
                    </h2>
                    {activeFilters.length ? (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-text hover:underline"
                      >
                        <X size={12} /> Reset
                      </button>
                    ) : null}
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      Sort
                    </p>
                    <Select
                      value={sort}
                      onChange={(next) => setParam("sort", next)}
                      options={SORTS}
                      ariaLabel="Sort results"
                      className="w-full"
                      height="h-10"
                      buttonClassName="font-medium"
                    />
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      Category
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <FilterChip
                        active={!category}
                        onClick={() => setParam("category", "")}
                      >
                        All
                      </FilterChip>
                      {CATEGORIES.map((value) => (
                        <FilterChip
                          key={value}
                          active={category === value}
                          onClick={() => setParam("category", value)}
                        >
                          {CATEGORY_LABELS[value]}
                        </FilterChip>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      Price (₹)
                    </p>
                    <form onSubmit={applyPrice} className="flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          value={minDraft}
                          onChange={(e) => setMinDraft(e.target.value)}
                          placeholder="Min"
                          aria-label="Minimum price"
                          className={`h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none ${FIELD_FOCUS_RING}`}
                        />
                        <span className="text-faint">–</span>
                        <input
                          type="number"
                          min="0"
                          value={maxDraft}
                          onChange={(e) => setMaxDraft(e.target.value)}
                          placeholder="Max"
                          aria-label="Maximum price"
                          className={`h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none ${FIELD_FOCUS_RING}`}
                        />
                      </div>
                      {priceError ? (
                        <p className="text-xs font-medium text-red-600">
                          {priceError}
                        </p>
                      ) : null}
                      <Button type="submit" size="sm" variant="subtle">
                        Apply price
                      </Button>
                    </form>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      Rating
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <FilterChip
                        active={rating == null}
                        onClick={() => setParam("rating", "")}
                      >
                        Any
                      </FilterChip>
                      {RATINGS.map((value) => (
                        <FilterChip
                          key={value}
                          active={rating === value}
                          onClick={() => setParam("rating", value)}
                        >
                          <span className="inline-flex items-center gap-1">
                            {value}
                            <Star size={11} className="fill-current" /> up
                          </span>
                        </FilterChip>
                      ))}
                    </div>
                  </div>
                </div>
              </Collapse>
            </aside>

            <div className="min-w-0 flex-1">
              {loading ? (
                <SearchSkeleton />
              ) : error ? (
                <EmptyState
                  title="Search is unavailable"
                  description={error}
                  action={
                    <Button variant="outline" onClick={() => setParam("q", q)}>
                      Try again
                    </Button>
                  }
                />
              ) : showEmpty ? (
                <div className="space-y-6">
                  <EmptyState
                    icon={<SearchIcon size={28} className="text-faint" />}
                    title={`No results for “${q}”`}
                    description="Try a different spelling, remove filters, or explore one of these searches."
                    action={
                      <div className="mt-2 flex flex-wrap justify-center gap-2">
                        <Link to="/shop">
                          <Button>Browse all products</Button>
                        </Link>
                        {activeFilters.length ? (
                          <Button variant="outline" onClick={resetFilters}>
                            Clear filters
                          </Button>
                        ) : null}
                      </div>
                    }
                  />
                  {related.length ? (
                    <div className="text-center">
                      <p className="text-xs font-semibold uppercase tracking-wide text-faint">
                        Try instead
                      </p>
                      <div className="mt-3 flex flex-wrap justify-center gap-2">
                        {related.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => applySearch(suggestion)}
                            className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    {activeFilters.map((label) => (
                      <span
                        key={label}
                        className="inline-flex items-center rounded-full bg-mist px-3 py-1 text-xs font-medium text-ink"
                      >
                        {label}
                      </span>
                    ))}
                    <span className="ml-auto text-xs text-faint">
                      {total} {total === 1 ? "result" : "results"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                    {items.map((item, index) => (
                      <ProductCard
                        key={item.id}
                        product={item}
                        index={index}
                        highlight={q}
                      />
                    ))}
                  </div>

                  <div className="mt-8 flex justify-center">
                    {hasMore ? (
                      <Button
                        variant="outline"
                        size="lg"
                        disabled={loadingMore}
                        onClick={() => setParam("page", page + 1)}
                      >
                        {loadingMore ? (
                          <>
                            <LoaderCircle size={16} className="animate-spin" />
                            Loading…
                          </>
                        ) : (
                          "Load more results"
                        )}
                      </Button>
                    ) : items.length > 0 ? (
                      <p className="text-sm text-faint">
                        You&apos;ve reached the end of the results.
                      </p>
                    ) : null}
                  </div>

                  {related.length ? (
                    <div className="mt-12 border-t border-line pt-8">
                      <h2 className="font-display text-lg font-semibold text-ink">
                        Related searches
                      </h2>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {related.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => applySearch(suggestion)}
                            className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink"
                          >
                            <Highlight text={suggestion} query={q} />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        )}
      </Container>
    </div>
  );
};

export default Search;
