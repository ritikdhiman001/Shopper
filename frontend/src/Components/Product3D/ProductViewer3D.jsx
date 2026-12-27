import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF, useProgress } from "@react-three/drei";
import { Box3, MathUtils, TOUCH, Vector3 } from "three";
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
import ViewerErrorBoundary from "./ViewerErrorBoundary";
import "./dracoDecoder";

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
 */

/** The distance limits, as a multiple of the model radius. */
const MIN_DISTANCE_FACTOR = 1.2;
const MAX_DISTANCE_FACTOR = 5;

const toolButtonClass =
  "grid h-9 w-9 place-items-center rounded-full border border-line bg-surface/90 text-ink backdrop-blur transition-[background-color,color,transform] duration-200 hover:bg-mist active:scale-95 disabled:cursor-not-allowed disabled:opacity-40";

/**
 * The loading indicator.
 *
 * The percentage comes from the loader itself, so the bar follows the real
 * download rather than guessing.
 */
const LoadingOverlay = () => {
  const { progress } = useProgress();

  return (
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
};

/**
 * The loaded model, centred and framed by the camera.
 */
const Model = ({ scene, onFramed }) => {
  const { camera, invalidate } = useThree();

  // The frame is worked out once, from the bounding box of the model, so a
  // model of any size fills the canvas. The callback is stable, so the
  // camera is never re-framed behind the shopper's back.
  useEffect(() => {
    const box = new Box3().setFromObject(scene);
    if (box.isEmpty()) return undefined;

    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const radius = Math.max(size.x, size.y, size.z) / 2 || 1;

    scene.position.set(-center.x, -center.y, -center.z);
    camera.position.set(0, size.y * 0.15, radius * 2.4);
    camera.near = radius / 100;
    camera.far = radius * 100;
    camera.updateProjectionMatrix();

    onFramed?.({ radius });
    invalidate();

    return undefined;
  }, [scene, camera, invalidate, onFramed]);

  return <primitive object={scene} />;
};

/**
 * Releases the GPU memory of the model when the viewer is closed.
 *
 * The loader keeps the file in its cache, so the cache entry is dropped as
 * well — otherwise the next product would reuse a disposed model.
 */
const useModelCleanup = (url, scene) => {
  useEffect(() => {
    if (!scene) return undefined;
    return () => {
      scene.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        const material = child.material;
        if (!material) return;
        const materials = Array.isArray(material) ? material : [material];
        for (const entry of materials) {
          for (const value of Object.values(entry || {})) {
            if (value && value.isTexture === true) value.dispose();
          }
          entry.dispose?.();
        }
      });
      try {
        useGLTF.clear(url);
      } catch {
        /* the cache is best-effort */
      }
    };
  }, [url, scene]);
};

/**
 * The model with its GPU memory released when the viewer closes.
 */
const ModelWithCleanup = ({ url, onFramed }) => {
  // Draco and Meshopt decoding are left on: a model compressed by a common
  // exporter then opens as well. Both decoders are only fetched when the
  // file actually uses them.
  const { scene } = useGLTF(url);
  useModelCleanup(url, scene);
  return <Model scene={scene} onFramed={onFramed} />;
};
/**
 * Hands the camera and the controls to the toolbar.
 */
const Rig = ({ apiRef, autoRotate }) => {
  const { camera, invalidate } = useThree();
  const controls = useRef(null);

  useEffect(() => {
    apiRef.current = { ...(apiRef.current || {}), camera, controls, invalidate };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, camera, invalidate]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.9}
      zoomSpeed={0.8}
      autoRotate={autoRotate}
      autoRotateSpeed={1.6}
      minDistance={0.1}
      maxDistance={100}
      // One finger rotates, two fingers zoom — the usual gesture on a phone.
      touches={{ ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }}
    />
  );
};

const ProductViewer3D = ({
  url,
  productName = "product",
  className = "",
  onError,
}) => {
  const containerRef = useRef(null);
  const apiRef = useRef(null);
  const radiusRef = useRef(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(null);
  const [visible, setVisible] = useState(true);
  const compact = useMemo(() => isCompactDevice(), []);

  // The framing callback is stable, so the camera is only set up once — a
  // re-render must not throw away the zoom the shopper has set.
  const handleFramed = useCallback((info) => {
    radiusRef.current = info.radius;
    setReady(true);
  }, []);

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

  const zoom = (factor) => {
    const api = apiRef.current;
    const controls = api?.controls?.current;
    if (!api?.camera || !controls || !radiusRef.current) return;

    const target = controls.target;
    const offset = api.camera.position.clone().sub(target);
    if (offset.lengthSq() === 0) return;

    const distance = offset.length() * factor;
    const clamped = MathUtils.clamp(
      distance,
      radiusRef.current * MIN_DISTANCE_FACTOR,
      radiusRef.current * MAX_DISTANCE_FACTOR,
    );
    api.camera.position
      .copy(target)
      .add(offset.normalize().multiplyScalar(clamped));
    controls.update();
    api.invalidate?.();
  };

  const reset = () => {
    const api = apiRef.current;
    const controls = api?.controls?.current;
    if (!api?.camera || !controls || !radiusRef.current) return;

    api.camera.position.set(0, radiusRef.current * 0.3, radiusRef.current * 2.4);
    controls.target.set(0, 0, 0);
    controls.update();
    api.invalidate?.();
  };

  const toggleFullscreen = async () => {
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
  };

  const spinning = autoRotate && visible;

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={`Interactive 3D view of ${productName}. Drag to rotate, pinch or scroll to zoom.`}
      className={`model-viewer relative overflow-hidden rounded-3xl border border-line bg-mist ${className}`}
    >
      <div className="absolute inset-0 touch-none">
        <Canvas
          dpr={compact ? [1, 1.5] : [1, 2]}
          frameloop={spinning ? "always" : "demand"}
          gl={{
            antialias: !compact,
            alpha: true,
            powerPreference: "high-performance",
          }}
          camera={{ position: [0, 0.5, 3], fov: 45 }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0);
          }}
        >
          <hemisphereLight args={["#ffffff", "#d8d8e0", 1.1]} />
          <directionalLight position={[3, 5, 4]} intensity={1.5} />
          <directionalLight position={[-4, 2, -3]} intensity={0.7} />
          <Suspense fallback={null}>
            <ViewerErrorBoundary
              onError={(error) => {
                setFailed(error);
                onError?.(error);
              }}
              fallback={(error) => {
                setFailed(error);
                return null;
              }}
            >
              <ModelWithCleanup url={url} onFramed={handleFramed} />
            </ViewerErrorBoundary>
          </Suspense>
          <Rig apiRef={apiRef} autoRotate={spinning} />
        </Canvas>
      </div>

      {!ready && !failed ? <LoadingOverlay /> : null}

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
