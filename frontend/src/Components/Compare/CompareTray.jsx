import { Link, useLocation } from "react-router-dom";
import { GitCompareArrows, X } from "lucide-react";
import { useShop } from "../../Context/ShopState";
import { Button } from "../UI/Primitives";
import { optimizeImage } from "../../lib/image";

/**
 * The floating comparison tray. It sits above the mobile bottom nav and is
 * hidden on the comparison page itself, where the full table is already shown.
 */
const CompareTray = () => {
  const { compare, products, compareLimit, removeCompare, clearCompare } = useShop();
  const { pathname } = useLocation();

  if (!compare.length || pathname === "/compare") return null;

  const items = compare
    .map((id) => products.find((p) => String(p.id) === String(id)))
    .filter(Boolean);

  if (!items.length) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-50 px-3 md:bottom-4">
      <div className="pointer-events-auto mx-auto flex w-full max-w-3xl items-center gap-2 rounded-2xl border border-line bg-surface/95 p-2.5 shadow-[0_18px_40px_-20px_rgba(11,11,15,0.45)] backdrop-blur-xl animate-rise sm:gap-3">
        <div className="hidden shrink-0 items-center gap-2 pl-1 text-ink sm:flex">
          <GitCompareArrows size={18} className="text-brand-text" />
          <span className="text-xs font-semibold">
            {items.length}/{compareLimit}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
          {items.map((product) => (
            <div
              key={product.id}
              className="group relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-line bg-mist"
            >
              <img
                src={optimizeImage(product.image, 120)}
                alt={product.name}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => removeCompare(product.id)}
                aria-label={`Remove ${product.name} from compare`}
                className="absolute right-0 top-0 grid h-4 w-4 place-items-center rounded-bl-md bg-ink/80 text-on-ink opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="hidden px-2 sm:inline-flex"
            onClick={clearCompare}
          >
            Clear
          </Button>
          <Link to="/compare">
            <Button variant="brand" size="sm">
              <GitCompareArrows size={15} /> Compare
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default CompareTray;
