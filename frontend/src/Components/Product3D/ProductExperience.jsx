import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Box, ImageIcon, Rotate3d } from "lucide-react";
import {
  has3dModel,
  isSupportedModelUrl,
  modelStreamUrl,
} from "../../lib/model3d";
import { Skeleton } from "../UI/Primitives";

/**
 * The product media area.
 *
 * A product with a 3D model is shown in the interactive viewer, and its
 * photographs stay one tap away. A product without a model simply keeps its
 * photograph, so nothing about the storefront changes for a product that has
 * no model yet.
 *
 * The viewer is a separate chunk: it is only downloaded once the shopper
 * actually reaches the media area, and a product without a model never
 * downloads it at all.
 */
const ProductViewer3D = lazy(() => import("./ProductViewer3D"));

const tabClass =
  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200";

const ViewerSkeleton = () => (
  <div className="relative overflow-hidden rounded-3xl border border-line bg-mist">
    <Skeleton className="aspect-[4/5] w-full rounded-3xl" />
    <div className="absolute inset-x-0 bottom-0 flex justify-center p-3">
      <span className="rounded-full border border-line bg-surface/90 px-3 py-1.5 text-xs font-semibold text-muted backdrop-blur">
        Preparing the 3D view…
      </span>
    </div>
  </div>
);

const ProductExperience = ({
  product,
  renderPhoto,
  className = "",
}) => {
  const modelAvailable = has3dModel(product);
  const modelSupported = isSupportedModelUrl(product?.model3dUrl);
  const offer3d = modelAvailable && modelSupported;

  const [mode, setMode] = useState(offer3d ? "3d" : "photo");
  const [near, setNear] = useState(false);
  const hostRef = useRef(null);

  // The 3D chunk is only fetched once the media area is close to the
  // viewport, so a shopper who scrolls past a product never pays for it.
  useEffect(() => {
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={hostRef} className={className}>
      {offer3d ? (
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("3d")}
            aria-pressed={mode === "3d"}
            className={`${tabClass} ${
              mode === "3d"
                ? "bg-ink text-on-ink"
                : "border border-line text-muted hover:bg-mist hover:text-ink"
            }`}
          >
            <Rotate3d size={14} /> 3D view
          </button>
          <button
            type="button"
            onClick={() => setMode("photo")}
            aria-pressed={mode === "photo"}
            className={`${tabClass} ${
              mode === "photo"
                ? "bg-ink text-on-ink"
                : "border border-line text-muted hover:bg-mist hover:text-ink"
            }`}
          >
            <ImageIcon size={14} /> Photos
          </button>
        </div>
      ) : null}

      {mode === "3d" && offer3d && near ? (
        <Suspense fallback={<ViewerSkeleton />}>
          <ProductViewer3D
            url={modelStreamUrl(product.id)}
            productName={product.name}
            className="aspect-[4/5] w-full"
          />
        </Suspense>
      ) : (
        renderPhoto?.()
      )}

      {modelAvailable && !modelSupported ? (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted">
          <Box size={14} />
          This product has a 3D file the viewer cannot open, so the
          photographs are shown instead.
        </p>
      ) : null}
    </div>
  );
};

export default ProductExperience;
