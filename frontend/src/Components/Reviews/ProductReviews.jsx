import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ImagePlus,
  MessageSquare,
  PenLine,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  createReview,
  deleteReview,
  getMyReview,
  getProductReviews,
  updateReview,
} from "../../lib/api";
import { formatDate } from "../../lib/format";
import { useShop } from "../../Context/ShopState";
import {
  Button,
  Container,
  EmptyState,
  Field,
  Input,
  Modal,
  Skeleton,
  Textarea,
} from "../UI/Primitives";

const MAX_IMAGES = 3;
const MAX_COMMENT = 2000;
const MAX_TITLE = 120;
const PAGE_SIZE = 5;

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "highest", label: "Highest rated" },
  { value: "lowest", label: "Lowest rated" },
];

const STATUS_LABEL = {
  APPROVED: "Published",
  PENDING: "In review",
  REJECTED: "Hidden by a moderator",
};

const StarIcon = ({ filled, size = 16, className = "" }) => (
  <Star
    size={size}
    strokeWidth={1.5}
    className={`${filled ? "fill-brand text-brand" : "fill-transparent text-line"} ${className}`}
  />
);

const StarRow = ({ value, size = 16 }) => (
  <span className="inline-flex items-center gap-0.5" aria-hidden="true">
    {Array.from({ length: 5 }).map((_, index) => (
      <StarIcon key={index} filled={index < Math.round(value)} size={size} />
    ))}
  </span>
);

const StarPicker = ({ value, onChange }) => (
  <div className="flex items-center gap-1.5" role="group" aria-label="Your rating">
    {Array.from({ length: 5 }).map((_, index) => {
      const star = index + 1;
      const selected = star <= value;
      return (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          aria-label={`${star} star${star > 1 ? "s" : ""}`}
          aria-pressed={selected}
          className="rounded-full p-1 transition-transform hover:scale-110 active:scale-95"
        >
          <StarIcon filled={selected} size={28} />
        </button>
      );
    })}
    <span className="ml-2 text-sm font-medium text-muted">
      {value ? `${value} / 5` : "Tap to rate"}
    </span>
  </div>
);

const AuthorAvatar = ({ name }) => (
  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand/10 font-display text-sm font-bold uppercase text-brand-text">
    {String(name || "S").slice(0, 1)}
  </span>
);

const ReviewItem = ({ review, highlight = false }) => (
  <li
    className={`rounded-2xl border p-5 ${
      highlight ? "border-brand/30 bg-brand/[0.04]" : "border-line bg-surface"
    }`}
  >
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <AuthorAvatar name={review.author} />
        <div>
          <p className="text-sm font-semibold text-ink">{review.author}</p>
          <p className="text-xs text-faint">{formatDate(review.createdAt)}</p>
        </div>
      </div>
      <StarRow value={review.rating} />
    </div>

    {review.title ? (
      <h4 className="mt-4 font-display text-base font-semibold text-ink">
        {review.title}
      </h4>
    ) : null}
    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">
      {review.comment}
    </p>

    {review.images?.length ? (
      <div className="mt-4 flex flex-wrap gap-2">
        {review.images.map((src, index) => (
          <a
            key={`${src}-${index}`}
            href={src}
            target="_blank"
            rel="noreferrer"
            className="h-20 w-20 overflow-hidden rounded-xl border border-line bg-mist"
          >
            <img
              src={src}
              alt={`Photo ${index + 1} from ${review.author}`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform hover:scale-105"
            />
          </a>
        ))}
      </div>
    ) : null}
  </li>
);

export default function ProductReviews({ productId, onSummaryChange }) {
  const { user } = useShop();

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [sort, setSort] = useState("newest");
  const [stars, setStars] = useState(null);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  const [myReview, setMyReview] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [keptImages, setKeptImages] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);
  const requestId = useRef(0);

  // A new product starts from a clean slate.
  useEffect(() => {
    setSort("newest");
    setStars(null);
    setPage(1);
    setItems([]);
    setSummary(null);
    setPagination(null);
  }, [productId]);

  useEffect(() => {
    const id = requestId.current + 1;
    requestId.current = id;
    const append = page > 1;

    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");

    getProductReviews(productId, {
      sort,
      rating: stars,
      page,
      limit: PAGE_SIZE,
    })
      .then((res) => {
        if (requestId.current !== id) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        setItems((prev) => (append ? [...prev, ...rows] : rows));
        setSummary(res?.summary ?? null);
        setPagination(res?.pagination ?? null);
      })
      .catch((err) => {
        if (requestId.current !== id) return;
        setError(err.message || "Could not load reviews");
      })
      .finally(() => {
        if (requestId.current !== id) return;
        setLoading(false);
        setLoadingMore(false);
      });
  }, [productId, sort, stars, page, refreshKey]);

  useEffect(() => {
    if (summary) onSummaryChange?.(summary);
  }, [summary, onSummaryChange]);

  const loadMine = useCallback(() => {
    if (!user?.id || !localStorage.getItem("token")) {
      setMyReview(null);
      return;
    }
    getMyReview(productId)
      .then((res) => setMyReview(res?.data ?? null))
      .catch(() => setMyReview(null));
  }, [productId, user?.id]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  const changeSort = (value) => {
    setPage(1);
    setItems([]);
    setSort(value);
  };

  const toggleStars = (value) => {
    setPage(1);
    setItems([]);
    setStars((current) => (current === value ? null : value));
  };

  const openCreate = () => {
    setEditing(null);
    setRating(0);
    setTitle("");
    setComment("");
    setKeptImages([]);
    setNewFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFormOpen(true);
  };

  const openEdit = (review) => {
    setEditing(review);
    setRating(review.rating);
    setTitle(review.title || "");
    setComment(review.comment || "");
    setKeptImages(review.images || []);
    setNewFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
  };

  const handleFiles = (event) => {
    const room = MAX_IMAGES - keptImages.length;
    const picked = Array.from(event.target.files || []).slice(0, Math.max(0, room));
    setNewFiles(picked);
  };

  const removeKept = (src) => setKeptImages((prev) => prev.filter((url) => url !== src));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    if (!rating) {
      toast.error("Pick a star rating first");
      return;
    }
    if (comment.trim().length < 5) {
      toast.error("Please write at least a few words");
      return;
    }

    const formData = new FormData();
    formData.append("rating", String(rating));
    formData.append("title", title.trim());
    formData.append("comment", comment.trim());
    if (editing) formData.append("images", JSON.stringify(keptImages));
    newFiles.forEach((file) => formData.append("images", file));

    setSaving(true);
    try {
      const res = editing
        ? await updateReview(editing.id, formData)
        : await createReview(productId, formData);
      toast.success(res?.message || "Thanks for your review");
      setMyReview(res?.data ?? myReview);
      setFormOpen(false);
      setPage(1);
      setItems([]);
      setRefreshKey((value) => value + 1);
      loadMine();
    } catch (err) {
      toast.error(err.message || "Could not save your review");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!myReview) return;
    if (!window.confirm("Delete your review? This cannot be undone.")) return;
    try {
      await deleteReview(myReview.id);
      toast.success("Your review was deleted");
      setMyReview(null);
      setPage(1);
      setItems([]);
      setRefreshKey((value) => value + 1);
    } catch (err) {
      toast.error(err.message || "Could not delete your review");
    }
  };

  const total = summary?.reviewCount ?? 0;
  const average = summary?.rating ?? 0;
  const distribution = summary?.distribution ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const signedIn = Boolean(user?.id);

  return (
    <section
      aria-labelledby="reviews-heading"
      className="border-t border-line bg-mist/40"
    >
      <Container className="py-12 sm:py-16">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
              Community
            </span>
            <h2
              id="reviews-heading"
              className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
            >
              Ratings &amp; reviews
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-muted">
              Real feedback from people who bought this piece.
            </p>
          </div>
          {signedIn ? (
            myReview ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => openEdit(myReview)}>
                  <PenLine size={15} /> Edit your review
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDelete}
                  className="text-red-600 hover:bg-red-500/10"
                >
                  <Trash2 size={15} /> Delete
                </Button>
              </div>
            ) : (
              <Button variant="brand" onClick={openCreate}>
                <PenLine size={15} /> Write a review
              </Button>
            )
          ) : (
            <Link
              to="/login"
              state={{ from: `/product/${productId}` }}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ink/15 bg-surface px-6 text-sm font-semibold text-ink transition-colors hover:border-ink hover:bg-mist"
            >
              <PenLine size={15} /> Sign in to review
            </Link>
          )}
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[300px_1fr] lg:gap-10">
          <aside className="h-fit rounded-3xl border border-line bg-surface p-6 lg:sticky lg:top-24">
            <div className="flex items-end gap-3">
              <span className="font-display text-5xl font-bold leading-none tracking-tight text-ink">
                {total ? average.toFixed(1) : "—"}
              </span>
              <div className="pb-1">
                <StarRow value={average} size={18} />
                <p className="mt-1 text-xs text-muted">
                  {total ? `${total} review${total === 1 ? "" : "s"}` : "No ratings yet"}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = distribution[star] ?? 0;
                const percent = total ? Math.round((count / total) * 100) : 0;
                const active = stars === star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => toggleStars(star)}
                    aria-pressed={active}
                    aria-label={`Filter by ${star} star reviews (${count})`}
                    className={`group flex items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors ${
                      active ? "bg-brand/10" : "hover:bg-mist"
                    }`}
                  >
                    <span className="flex w-8 items-center gap-0.5 text-xs font-semibold text-muted">
                      {star}
                      <Star size={11} className="fill-brand text-brand" />
                    </span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                      <span
                        className="block h-full rounded-full bg-brand transition-all duration-500"
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                    <span className="w-7 text-right text-xs tabular-nums text-faint">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {myReview ? (
              <div className="mt-6 rounded-2xl border border-line bg-mist/60 p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Your review
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <StarRow value={myReview.rating} size={14} />
                  <span className="text-xs text-faint">
                    {STATUS_LABEL[myReview.status] || myReview.status}
                  </span>
                </div>
                {myReview.status !== "APPROVED" ? (
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    {myReview.status === "PENDING"
                      ? "A moderator will publish this shortly."
                      : "This review is hidden from shoppers. Edit it to send it back for review."}
                  </p>
                ) : null}
              </div>
            ) : null}
          </aside>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="review-sort" className="sr-only">
                  Sort reviews
                </label>
                <select
                  id="review-sort"
                  value={sort}
                  onChange={(event) => changeSort(event.target.value)}
                  className="h-10 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand/60"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {stars ? (
                  <button
                    type="button"
                    onClick={() => toggleStars(stars)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand/10 px-3.5 text-sm font-semibold text-brand-text"
                  >
                    {stars} star{stars === 1 ? "" : "s"}
                    <X size={14} />
                  </button>
                ) : null}
              </div>
              <span className="text-xs text-faint">
                {pagination?.total ?? 0} matching review
                {(pagination?.total ?? 0) === 1 ? "" : "s"}
              </span>
            </div>

            <div className="mt-5">
              {loading ? (
                <div className="flex flex-col gap-3" aria-busy="true">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-32 w-full rounded-2xl" />
                  ))}
                </div>
              ) : error ? (
                <div className="rounded-2xl border border-line bg-surface p-6 text-center">
                  <p className="text-sm font-semibold text-red-600">{error}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setRefreshKey((value) => value + 1)}
                  >
                    Try again
                  </Button>
                </div>
              ) : items.length === 0 ? (
                <EmptyState
                  icon={<MessageSquare size={28} className="text-muted" />}
                  title={stars ? `No ${stars}-star reviews yet` : "No reviews yet"}
                  description={
                    stars
                      ? "Try a different star filter, or share your own experience."
                      : "Be the first to share how this piece fits, feels and wears."
                  }
                  action={
                    signedIn && !stars ? (
                      <Button variant="brand" size="sm" onClick={openCreate}>
                        Write the first review
                      </Button>
                    ) : null
                  }
                />
              ) : (
                <>
                  <ul className="flex flex-col gap-3">
                    {items.map((review) => (
                      <ReviewItem
                        key={review.id}
                        review={review}
                        highlight={myReview?.id === review.id}
                      />
                    ))}
                  </ul>

                  {pagination?.hasMore ? (
                    <div className="mt-6 flex justify-center">
                      <Button
                        variant="outline"
                        onClick={() => setPage((value) => value + 1)}
                        disabled={loadingMore}
                      >
                        {loadingMore ? "Loading…" : "Load more reviews"}
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
      </Container>

      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editing ? "Edit your review" : "Write a review"}
        maxWidth="max-w-xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={closeForm} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="review-form"
              variant="brand"
              disabled={saving || !rating || comment.trim().length < 5}
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Publish review"}
            </Button>
          </div>
        }
      >
        <form
          id="review-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-5 p-5"
        >
          <Field label="Your rating">
            <StarPicker value={rating} onChange={setRating} />
          </Field>

          <Field
            label="Headline"
            hint={`Optional — up to ${MAX_TITLE} characters`}
          >
            <Input
              value={title}
              maxLength={MAX_TITLE}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Sums up your experience"
            />
          </Field>

          <Field
            label="Your review"
            hint={`${comment.length}/${MAX_COMMENT} characters`}
          >
            <Textarea
              value={comment}
              maxLength={MAX_COMMENT}
              onChange={(event) => setComment(event.target.value)}
              placeholder="How is the fit, fabric and quality? What did you like or not?"
              required
              minLength={5}
              rows={5}
            />
          </Field>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">
              Photos (optional)
            </span>
            <p className="text-xs text-faint">
              Up to {MAX_IMAGES} images, 5 MB each.
            </p>

            {keptImages.length || newFiles.length ? (
              <div className="flex flex-wrap gap-2">
                {keptImages.map((src) => (
                  <span
                    key={src}
                    className="relative h-16 w-16 overflow-hidden rounded-xl border border-line"
                  >
                    <img src={src} alt="Review photo" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeKept(src)}
                      aria-label="Remove photo"
                      className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-overlay text-white"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
                {newFiles.map((file, index) => (
                  <span
                    key={`${file.name}-${index}`}
                    className="relative flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line bg-mist px-1 text-center"
                  >
                    <ImagePlus size={16} className="text-muted" />
                    <span className="w-full truncate text-[9px] text-muted">
                      {file.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewFiles((prev) => prev.filter((_, i) => i !== index))
                      }
                      aria-label={`Remove ${file.name}`}
                      className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-overlay text-white"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <label
              className={`inline-flex h-10 w-fit cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink ${
                keptImages.length >= MAX_IMAGES ? "pointer-events-none opacity-50" : ""
              }`}
            >
              <ImagePlus size={16} />
              Add photos
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={handleFiles}
                disabled={keptImages.length >= MAX_IMAGES}
              />
            </label>
          </div>

          {myReview?.status === "REJECTED" ? (
            <p className="rounded-xl bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              Saving will send this review back for moderation.
            </p>
          ) : null}
        </form>
      </Modal>
    </section>
  );
}
