import { FIELD_FOCUS_RING } from "../../lib/fieldStyles";
import { useEffect, useState } from "react";
import {
  Check,
  EyeOff,
  MessageSquare,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  deleteReview,
  getAdminReviews,
  handleAdminAuthFailure,
  moderateReview,
} from "../../lib/api";
import { formatDate } from "../../lib/format";
import { usePageMeta } from "../../hooks/usePageMeta";
import { DataTable, Pagination } from "../UI/DataTable";

const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Published" },
  { value: "REJECTED", label: "Hidden" },
];

const STATUS_STYLE = {
  APPROVED: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  PENDING: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  REJECTED: "bg-red-500/10 text-red-600 dark:text-red-400",
};

const STATUS_LABEL = {
  APPROVED: "Published",
  PENDING: "Pending",
  REJECTED: "Hidden",
};

const Stars = ({ value }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
    {Array.from({ length: 5 }).map((_, index) => (
      <Star
        key={index}
        size={13}
        strokeWidth={1.5}
        className={
          index < value ? "fill-brand text-brand" : "fill-transparent text-line"
        }
      />
    ))}
  </span>
);

const Reviews = () => {
  usePageMeta({ title: "Admin reviews", noindex: true });

  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [actingId, setActingId] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(query.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError("");
    getAdminReviews({ status, q: search, page, limit: 20 })
      .then((res) => {
        if (!active) return;
        setData(Array.isArray(res?.data) ? res.data : []);
        setPagination(res?.pagination ?? null);
      })
      .catch((err) => {
        if (!active) return;
        if (handleAdminAuthFailure(err)) return;
        setError(err.message || "Failed to load reviews");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, search, page, refreshKey]);

  const changeStatusFilter = (next) => {
    setStatus(next);
    setPage(1);
  };

  const moderate = async (review, nextStatus) => {
    setActingId(review.id);
    try {
      await moderateReview(review.id, nextStatus);
      toast.success(`Review marked ${STATUS_LABEL[nextStatus].toLowerCase()}`);
      setData((prev) =>
        prev.map((row) =>
          row.id === review.id ? { ...row, status: nextStatus } : row,
        ),
      );
      setRefreshKey((value) => value + 1);
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not update the review");
    } finally {
      setActingId("");
    }
  };

  const remove = async (review) => {
    if (!window.confirm("Delete this review permanently?")) return;
    setActingId(review.id);
    try {
      await deleteReview(review.id);
      toast.success("Review deleted");
      setData((prev) => prev.filter((row) => row.id !== review.id));
      setRefreshKey((value) => value + 1);
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Could not delete the review");
    } finally {
      setActingId("");
    }
  };

  const total = pagination?.total ?? data.length;
  const totalPages = Math.max(1, Math.ceil(total / (pagination?.limit || 20)));

  const columns = [
    {
      key: "product",
      header: "Product",
      mobile: "title",
      cell: (review) => (
        <div className="flex items-center gap-3">
          {review.product?.image ? (
            <img
              src={review.product.image}
              alt=""
              className="h-11 w-11 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-mist text-faint">
              <MessageSquare size={16} />
            </span>
          )}
          <span className="font-medium text-ink">
            {review.product?.name || "Deleted product"}
          </span>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (review) => (
        <div className="flex flex-col">
          <span className="font-medium text-ink">
            {review.customer?.name || review.author || "Customer"}
          </span>
          {review.customer?.email ? (
            <span className="break-words text-xs text-muted">
              {review.customer.email}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "rating",
      header: "Rating",
      cell: (review) => <Stars value={review.rating} />,
    },
    {
      key: "review",
      header: "Review",
      cell: (review) => (
        <div className="max-w-[280px]">
          {review.title ? (
            <p className="truncate font-semibold text-ink">{review.title}</p>
          ) : null}
          <p className="line-clamp-2 break-words text-xs leading-relaxed text-muted">
            {review.comment}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (review) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${
            STATUS_STYLE[review.status] || "bg-mist text-muted"
          }`}
        >
          {STATUS_LABEL[review.status] || review.status}
        </span>
      ),
    },
    {
      key: "date",
      header: "Date",
      className: "whitespace-nowrap",
      cell: (review) => (
        <span className="text-muted">{formatDate(review.createdAt)}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      mobile: "footer",
      cell: (review) => {
        const busy = actingId === review.id;
        return (
          <div className="flex items-center justify-center gap-1">
            {review.status !== "APPROVED" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => moderate(review, "APPROVED")}
                aria-label="Publish review"
                title="Publish"
                className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-emerald-500/10 hover:text-emerald-600 disabled:opacity-40"
              >
                <Check size={17} />
              </button>
            ) : null}
            {review.status !== "REJECTED" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => moderate(review, "REJECTED")}
                aria-label="Hide review"
                title="Hide"
                className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-amber-500/10 hover:text-amber-600 disabled:opacity-40"
              >
                <EyeOff size={17} />
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => moderate(review, "PENDING")}
                aria-label="Send review back to the queue"
                title="Send back to pending"
                className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-ink disabled:opacity-40"
              >
                <RotateCcw size={17} />
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => remove(review)}
              aria-label="Delete review"
              title="Delete"
              className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-red-500/10 hover:text-red-600 disabled:opacity-40"
            >
              <Trash2 size={17} />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Moderation
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Reviews &amp; ratings
          </h1>
          <p className="mt-1 text-sm text-muted">
            Publish, hide or remove customer feedback.
          </p>
        </div>
        <div className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink">
          <MessageSquare size={17} className="text-muted" />
          {total} {total === 1 ? "review" : "reviews"}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value || "all"}
              type="button"
              onClick={() => changeStatusFilter(filter.value)}
              aria-pressed={status === filter.value}
              className={`h-9 rounded-full px-4 text-sm font-semibold transition-colors ${
                status === filter.value
                  ? "bg-ink text-on-ink"
                  : "border border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search reviews, products, customers"
            aria-label="Search reviews"
            className={`h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-sm text-ink outline-none transition-colors placeholder:text-faint ${FIELD_FOCUS_RING}`}
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={data}
        loading={isLoading && data.length === 0}
        error={error}
        onRetry={() => setRefreshKey((value) => value + 1)}
        ariaLabel="Reviews"
        label="reviews"
        minWidthClass="min-w-[880px]"
        empty={{
          icon: <MessageSquare className="h-7 w-7" />,
          title: "No reviews found",
          description: "Reviews will appear here as customers write them.",
        }}
      />

      <Pagination
        page={page}
        totalPages={totalPages}
        total={total}
        hasMore={pagination?.hasMore}
        loading={isLoading}
        onChange={setPage}
      />
    </div>
  );
};

export default Reviews;
