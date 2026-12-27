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
import DataTable, {
  Pagination,
  StatusBadge,
  TableActionButton,
} from "../UI/DataTable";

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

      <DataTable
        tableLabel="Reviews"
        rows={data}
        loading={isLoading}
        error={error}
        onRetry={() => setRefreshKey((value) => value + 1)}
        empty={{
          icon: MessageSquare,
          title: "No reviews found",
          description: "Reviews will appear here as customers write them.",
        }}
        columns={[
          {
            key: "product",
            header: "Product",
            render: (review) => (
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
                <span className="max-w-44 truncate font-medium text-ink">
                  {review.product?.name || "Deleted product"}
                </span>
              </div>
            ),
          },
          {
            key: "customer",
            header: "Customer",
            render: (review) => (
              <div className="min-w-0">
                <span className="block max-w-40 truncate font-medium text-ink">
                  {review.customer?.name || review.author}
                </span>
                <span className="block max-w-40 truncate text-xs text-muted">
                  {review.customer?.email}
                </span>
              </div>
            ),
          },
          {
            key: "rating",
            header: "Rating",
            className: "hidden xl:table-cell",
            render: (review) => <Stars value={review.rating} />,
          },
          {
            key: "review",
            header: "Review",
            className: "hidden xl:table-cell",
            render: (review) => (
              <div className="max-w-64">
                {review.title ? (
                  <p className="truncate font-semibold text-ink">
                    {review.title}
                  </p>
                ) : null}
                <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                  {review.comment}
                </p>
              </div>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (review) => (
              <StatusBadge
                className={STATUS_STYLE[review.status] || "bg-mist text-muted"}
              >
                {STATUS_LABEL[review.status] || review.status}
              </StatusBadge>
            ),
          },
          {
            key: "date",
            header: "Date",
            className: "hidden 2xl:table-cell",
            render: (review) => (
              <span className="whitespace-nowrap text-muted">
                {formatDate(review.createdAt)}
              </span>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            align: "right",
            className: "w-36",
            render: (review) => {
              const busy = actingId === review.id;
              return (
                <div className="flex items-center justify-end gap-1.5">
                  {review.status !== "APPROVED" ? (
                    <TableActionButton
                      label="Publish review"
                      title="Publish"
                      tone="success"
                      disabled={busy}
                      onClick={() => moderate(review, "APPROVED")}
                    >
                      <Check size={16} />
                    </TableActionButton>
                  ) : null}
                  {review.status !== "REJECTED" ? (
                    <TableActionButton
                      label="Hide review"
                      title="Hide"
                      tone="warning"
                      disabled={busy}
                      onClick={() => moderate(review, "REJECTED")}
                    >
                      <EyeOff size={16} />
                    </TableActionButton>
                  ) : (
                    <TableActionButton
                      label="Send review back to the queue"
                      title="Send back to pending"
                      disabled={busy}
                      onClick={() => moderate(review, "PENDING")}
                    >
                      <RotateCcw size={16} />
                    </TableActionButton>
                  )}
                  <TableActionButton
                    label="Delete review"
                    title="Delete"
                    tone="danger"
                    disabled={busy}
                    onClick={() => remove(review)}
                  >
                    <Trash2 size={16} />
                  </TableActionButton>
                </div>
              );
            },
          },
        ]}
        renderMobileItem={(review) => {
          const busy = actingId === review.id;
          return (
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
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
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {review.product?.name || "Deleted product"}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {review.customer?.name || review.author}
                    {review.customer?.email
                      ? ` · ${review.customer.email}`
                      : ""}
                  </p>
                </div>
                <StatusBadge
                  className={STATUS_STYLE[review.status] || "bg-mist text-muted"}
                >
                  {STATUS_LABEL[review.status] || review.status}
                </StatusBadge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Stars value={review.rating} />
                <span className="text-xs text-faint">
                  {formatDate(review.createdAt)}
                </span>
              </div>
              {(review.title || review.comment) && (
                <div className="rounded-xl bg-mist/60 px-3 py-2">
                  {review.title ? (
                    <p className="text-sm font-semibold text-ink">
                      {review.title}
                    </p>
                  ) : null}
                  {review.comment ? (
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      {review.comment}
                    </p>
                  ) : null}
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-1.5">
                {review.status !== "APPROVED" ? (
                  <TableActionButton
                    label="Publish review"
                    title="Publish"
                    tone="success"
                    disabled={busy}
                    onClick={() => moderate(review, "APPROVED")}
                  >
                    <Check size={16} />
                  </TableActionButton>
                ) : null}
                {review.status !== "REJECTED" ? (
                  <TableActionButton
                    label="Hide review"
                    title="Hide"
                    tone="warning"
                    disabled={busy}
                    onClick={() => moderate(review, "REJECTED")}
                  >
                    <EyeOff size={16} />
                  </TableActionButton>
                ) : (
                  <TableActionButton
                    label="Send review back to the queue"
                    title="Send back to pending"
                    disabled={busy}
                    onClick={() => moderate(review, "PENDING")}
                  >
                    <RotateCcw size={16} />
                  </TableActionButton>
                )}
                <TableActionButton
                  label="Delete review"
                  title="Delete"
                  tone="danger"
                  disabled={busy}
                  onClick={() => remove(review)}
                >
                  <Trash2 size={16} />
                </TableActionButton>
              </div>
            </div>
          );
        }}
      />

      <Pagination
        page={pagination?.page ?? page}
        totalPages={Math.max(
          1,
          Math.ceil((pagination?.total ?? data.length) / (pagination?.limit || 20)),
        )}
        total={total}
        hasMore={Boolean(pagination?.hasMore)}
        loading={isLoading}
        onPrevious={() => setPage((value) => Math.max(1, value - 1))}
        onNext={() => setPage((value) => value + 1)}
      />
    </div>
  );
};

export default Reviews;
