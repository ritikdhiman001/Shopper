import { Link } from "react-router-dom";
import { Heart, Plus, Check, GitCompareArrows } from "lucide-react";
import { useShop } from "../../Context/ShopState";
import { currency, discountPercent } from "../../lib/format";
import { Rating } from "../UI/Primitives";
import { optimizeImage, srcSet } from "../../lib/image";
import Highlight from "../Search/Highlight";

const ProductCard = ({ product, index = 0, compact = false, highlight = "" }) => {
  const {
    addToCart,
    cartItems,
    wishlist,
    toggleWishlist,
    compare,
    compareLimit,
    toggleCompare,
  } = useShop();
  if (!product) return null;

  const { id, name, image, price, discountPrice, category } = product;
  const off = discountPercent(price, discountPrice);
  const rating = Number(product.rating);
  const hasRating = Number.isFinite(rating) && rating > 0;
  const reviewCount = Number(product.reviewCount ?? product.ratingCount ?? 0);
  const wished = wishlist.includes(id);
  const inCart = Boolean(cartItems[id]);
  const comparing = compare.includes(id);
  const compareFull = !comparing && compare.length >= compareLimit;

  return (
    <article
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-all duration-300 hover:-translate-y-1 hover:border-ink/10 hover:shadow-[0_18px_40px_-24px_rgba(11,11,15,0.35)]"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-mist">
        <Link to={`/product/${id}`} className="block h-full w-full">
          <img
            src={optimizeImage(image, 600)}
            srcSet={srcSet(image, [400, 800, 1200])}
            alt={name}
            loading="lazy"
            decoding="async"
            width={600}
            height={750}
            className="h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.07]"
          />
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {off > 0 ? (
            <span className="rounded-full bg-brand-solid px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
              {off}% OFF
            </span>
          ) : null}
          {category ? (
            <span className="rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink backdrop-blur">
              {category.toLowerCase()}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
          onClick={() => toggleWishlist(id)}
          className={`absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full backdrop-blur transition-all duration-200 active:scale-90 ${
            wished
              ? "bg-brand-solid text-white"
              : "bg-surface/85 text-ink hover:bg-surface"
          }`}
        >
          <Heart size={16} className={wished ? "fill-current" : ""} />
        </button>

        <button
          type="button"
          aria-label={comparing ? "Remove from compare" : "Add to compare"}
          aria-pressed={comparing}
          disabled={compareFull}
          onClick={() => toggleCompare(id)}
          title={compareFull ? "Compare list is full" : "Compare"}
          className={`absolute right-3 top-14 grid h-9 w-9 place-items-center rounded-full backdrop-blur transition-all duration-200 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40 ${
            comparing
              ? "bg-ink text-on-ink"
              : "bg-surface/85 text-ink hover:bg-surface"
          }`}
        >
          <GitCompareArrows size={16} />
        </button>

        <button
          type="button"
          onClick={() => addToCart(id)}
          aria-label="Add to cart"
          className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-3 items-center justify-center rounded-full bg-ink text-on-ink opacity-0 shadow-lg transition-all duration-300 hover:bg-brand-solid active:scale-90 group-hover:translate-y-0 group-hover:opacity-100 max-md:translate-y-0 max-md:opacity-100"
        >
          {inCart ? <Check size={17} /> : <Plus size={17} />}
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        {!compact && hasRating ? (
          <Rating value={rating} count={reviewCount || undefined} />
        ) : null}
        <Link
          to={`/product/${id}`}
          className="line-clamp-2 font-display text-[15px] font-semibold leading-snug text-ink transition-colors hover:text-brand-text"
        >
          {highlight ? (
            <Highlight text={name} query={highlight} />
          ) : (
            name
          )}
        </Link>
        <div className="mt-1 flex flex-wrap items-baseline gap-2">
          <span className="font-display text-lg font-bold text-ink">
            {currency(discountPrice)}
          </span>
          {off > 0 ? (
            <span className="text-sm text-faint line-through">
              {currency(price)}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
