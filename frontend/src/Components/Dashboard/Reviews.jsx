import { FIELD_FOCUS_RING } from "../../lib/fieldStyles";
import { useEffect, useState } from "react";
import {
  Check,
  EyeOff,
  LoaderCircle,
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

  return (
    <div className="flex flex-col gap-6">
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

      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[960px] text-left">
            <thead className="sticky top-0 z-10 bg-mist">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-muted">
                <th className="px-5 py-4">Product</th>
                <th className="px-5 py-4">Customer</th>
                <th className="px-5 py-4">Rating</th>
                <th className="px-5 py-4">Review</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Date</th>
                <th className="px-5 py-4 text-center">Actions</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="7" className="px-6 py-20 text-center">
                    <LoaderCircle className="mx-auto h-9 w-9 animate-spin text-muted" />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="7" className="px-6 py-20 text-center">
                    <p className="font-semibold text-red-600">{error}</p>
                    <button
                      type="button"
                      onClick={() => setRefreshKey((value) => value + 1)}
                      className="mt-3 text-sm font-semibold text-brand-text hover:underline"
                    >
                      Try again
                    </button>
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-6 py-20 text-center">
                    <div className="flex flex-col items-center">
                      <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-mist text-muted">
                        <MessageSquare className="h-7 w-7" />
                      </div>
                      <p className="font-display font-semibold text-ink">
                        No reviews found
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        Reviews will appear here as customers write them.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                data.map((review) => {
                  const busy = actingId === review.id;
                  return (
                    <tr
                      key={review.id}
                      className="border-b border-line align-top text-sm transition-colors last:border-0 hover:bg-mist/60"
                    >
                      <td className="px-5 py-4">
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
                          <span className="max-w-[180px] truncate font-medium text-ink">
                            {review.product?.name || "Deleted product"}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-col">
                          <span className="font-medium text-ink">
                            {review.customer?.name || review.author}
                          </span>
                          <span className="text-xs text-muted">
                            {review.customer?.email}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <Stars value={review.rating} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="max-w-[280px]">
                          {review.title ? (
                            <p className="truncate font-semibold text-ink">
                              {review.title}
                            </p>
                          ) : null}
                          <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                            {review.comment}
                          </p>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${
                            STATUS_STYLE[review.status] || "bg-mist text-muted"
                          }`}
                        >
                          {STATUS_LABEL[review.status] || review.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-muted">
                        {formatDate(review.createdAt)}
                      </td>
                      <td className="px-5 py-4">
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
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {pagination && pagination.total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">
            Page {pagination.page} of{" "}
            {Math.max(1, Math.ceil(pagination.total / pagination.limit))} ·{" "}
            {pagination.total} total
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="h-9 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!pagination.hasMore || isLoading}
              onClick={() => setPage((value) => value + 1)}
              className="h-9 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default Reviews;
