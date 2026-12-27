import { useCallback, useEffect, useRef, useState } from "react";
import {
  LoaderCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { isCompactDevice } from "../../lib/model3d";
import { createThreeViewer } from "./threeViewer";

/**
 * The interactive 3D product viewer.
 *
 * The model is loaded once and then spun by the camera, so a product with a
 * heavy mesh still feels responsive: the renderer only draws a frame when
 * something actually changed, and the auto-rotation is the one mode that
 * keeps the frame rate going.
 *
 * Gestures:
 *   - drag or one finger — rotate the model a full 360°
 *   - wheel or a pinch — zoom in and out
 *   - the toolbar — auto-rotate, zoom, reset and fullscreen
 *
 * The toolbar buttons mirror the gestures, so the viewer is fully usable
 * with a keyboard and on a phone where a pinch is awkward.
 *
 * The scene itself is driven by three.js directly (see `threeViewer.js`);
 * this component owns the toolbar and the states around it.
 */

const toolButtonClass =
  "pointer-events-auto grid h-9 w-9 place-items-center rounded-full border border-line bg-surface/90 text-ink backdrop-blur transition-[background-color,color,transform] duration-200 hover:bg-mist active:scale-95 disabled:cursor-not-allowed disabled:opacity-40";

/**
 * The loading indicator.
 *
 * The percentage comes from the loader itself, so the bar follows the real
 * download rather than guessing.
 */
const LoadingOverlay = ({ progress }) => (
  <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-surface/70 backdrop-blur-sm">
    <div className="flex w-40 flex-col items-center gap-3">
      <LoaderCircle className="h-6 w-6 animate-spin text-brand-text" />
      <div className="h-1 w-full overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-200"
          style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
        />
      </div>
      <span className="text-xs font-medium text-muted">
        Loading 3D model… {Math.round(progress)}%
      </span>
    </div>
  </div>
);

const ProductViewer3D = ({
  url,
  productName = "product",
  className = "",
  onError,
}) => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(null);
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(true);

  // The fullscreen state is owned by the browser, so it is read back from
  // the document rather than guessed.
  useEffect(() => {
    const onChange = () => {
      setFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Nothing is drawn while the viewer is off screen, which saves the battery
  // on a phone when the shopper scrolls past the product.
  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // The scene is created once and thrown away with the component, so the GPU
  // memory of a model is released when the shopper leaves the product.
  const handleError = useCallback(
    (error) => {
      setFailed(error);
      onError?.(error);
    },
    [onError],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !url) return undefined;

    const viewer = createThreeViewer({
      canvas,
      url,
      compact: isCompactDevice(),
      onProgress: setProgress,
      onReady: () => setReady(true),
      onError: handleError,
    });
    viewerRef.current = viewer;

    return () => {
      viewerRef.current = null;
      viewer.dispose();
    };
  }, [url, handleError]);

  useEffect(() => {
    viewerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    viewerRef.current?.setVisible(visible);
  }, [visible]);

  const zoom = useCallback((factor) => {
    viewerRef.current?.zoom(factor);
  }, []);

  const reset = useCallback(() => {
    viewerRef.current?.reset();
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const node = containerRef.current;
    if (!node) return;
    try {
      if (document.fullscreenElement === node) {
        await document.exitFullscreen();
      } else if (node.requestFullscreen) {
        await node.requestFullscreen();
      }
    } catch {
      /* the browser refused — the viewer stays as it is */
    }
  }, []);

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={`Interactive 3D view of ${productName}. Drag to rotate, pinch or scroll to zoom.`}
      className={`model-viewer relative overflow-hidden rounded-3xl border border-line bg-mist ${className}`}
    >
      <div className="absolute inset-0 touch-none">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>

      {!ready && !failed ? <LoadingOverlay progress={progress} /> : null}

      {failed ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-surface/85 p-6 text-center backdrop-blur-sm">
          <div className="flex max-w-xs flex-col items-center gap-2">
            <p className="font-display text-base font-semibold text-ink">
              The 3D model could not be shown
            </p>
            <p className="text-sm text-muted">
              The file may be too heavy for this device, or the connection
              dropped. The photographs show the same product.
            </p>
          </div>
        </div>
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-center justify-center gap-2 p-3">
        <button
          type="button"
          onClick={() => setAutoRotate((value) => !value)}
          aria-pressed={autoRotate}
          aria-label={autoRotate ? "Pause rotation" : "Start rotation"}
          className={toolButtonClass}
        >
          {autoRotate ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button
          type="button"
          onClick={() => zoom(0.8)}
          aria-label="Zoom in"
          className={toolButtonClass}
          disabled={!ready}
        >
          <ZoomIn size={15} />
        </button>
        <button
          type="button"
          onClick={() => zoom(1.25)}
          aria-label="Zoom out"
          className={toolButtonClass}
          disabled={!ready}
        >
          <ZoomOut size={15} />
        </button>
        <button
          type="button"
          onClick={reset}
          aria-label="Reset the view"
          className={toolButtonClass}
          disabled={!ready}
        >
          <RotateCcw size={15} />
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={fullscreen ? "Exit fullscreen" : "View fullscreen"}
          className={toolButtonClass}
        >
          {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>
    </div>
  );
};

export default ProductViewer3D;
