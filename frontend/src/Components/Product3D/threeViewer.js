/**
 * The 3D viewer, built directly on three.js.
 *
 * The viewer used to be assembled with React Three Fiber, but that library
 * registers the whole three.js namespace in its element catalogue, which
 * stops the bundler from dropping the parts of three a product viewer never
 * uses — the viewer alone was over a megabyte. Driving three.js directly
 * keeps only what is really needed: a renderer, a camera, two lights, the
 * orbit controls and the glTF loader.
 *
 * The scene is imperative on purpose: the model is loaded once and then
 * rotated, so there is no scene graph to reconcile on every frame. The React
 * component around it owns the toolbar and the states; everything that
 * touches three.js lives here.
 */
import {
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  PerspectiveCamera,
  Scene,
  TOUCH,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/**
 * The Draco decoder is served by this app, not by a public CDN.
 *
 * A `.glb` compressed with Draco needs the decoder before the model can be
 * shown. The decoder files that ship with three.js are copied into the build
 * and served from this app's own origin, so a shopper's browser never
 * depends on a third-party host being reachable and correct — the viewer
 * also works on a locked-down network and behind a strict content-security
 * policy. The decoder is only downloaded when a model actually uses Draco.
 */

/** The distance limits, as a multiple of the model radius. */
const MIN_DISTANCE_FACTOR = 1.2;
const MAX_DISTANCE_FACTOR = 5;

/** How fast the model turns on its own, in radians per second. */
const AUTO_ROTATE_SPEED = 0.35;

/**
 * Builds a loader that opens the formats a product can have.
 *
 * Draco and Meshopt decoding stay on: a model compressed by a common
 * exporter then opens as well. The decoders are only fetched when the file
 * actually uses them.
 */
const DRACO_DECODER_PATH = `${import.meta.env.BASE_URL}draco/`;

const createLoader = () => {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_DECODER_PATH);
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return { loader, draco };
};

/**
 * Releases the GPU memory of a loaded model.
 */
const disposeModel = (scene) => {
  scene?.traverse((child) => {
    child.geometry?.dispose();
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
};

/**
 * Creates the viewer.
 *
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   url: string,
 *   compact?: boolean,
 *   onProgress?: (progress: number) => void,
 *   onError?: (error: Error) => void,
 *   onReady?: (info: { radius: number }) => void,
 * }} options
 * @returns {{
 *   setAutoRotate: (value: boolean) => void,
 *   setVisible: (value: boolean) => void,
 *   zoom: (factor: number) => void,
 *   reset: () => void,
 *   dispose: () => void,
 * }}
 */
export const createThreeViewer = ({
  canvas,
  url,
  compact = false,
  onProgress,
  onError,
  onReady,
}) => {
  let renderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: !compact,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch (cause) {
    // No WebGL (an old device, a blocked driver, a reduced browser): report
    // it as a real cause instead of letting the constructor throw into React.
    const error = new Error("WebGL is not available on this device");
    error.code = "MODEL_WEBGL_UNAVAILABLE";
    error.cause = cause;
    onError?.(error);
    const noop = () => {};
    return {
      setAutoRotate: noop,
      setVisible: noop,
      zoom: noop,
      reset: noop,
      dispose: noop,
    };
  }
  renderer.setPixelRatio(
    Math.min(globalThis.devicePixelRatio || 1, compact ? 1.5 : 2),
  );
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();

  const camera = new PerspectiveCamera(45, 1, 0.1, 1000);
  camera.position.set(0, 0.5, 3);

  scene.add(new HemisphereLight("#ffffff", "#d8d8e0", 1.1));
  const key = new DirectionalLight("#ffffff", 1.5);
  key.position.set(3, 5, 4);
  scene.add(key);
  const fill = new DirectionalLight("#ffffff", 0.7);
  fill.position.set(-4, 2, -3);
  scene.add(fill);

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.18;
  controls.rotateSpeed = 0.9;
  controls.zoomSpeed = 0.8;
  controls.minDistance = 0.1;
  controls.maxDistance = 100;
  // One finger rotates, two fingers zoom — the usual gesture on a phone.
  controls.touches.ONE = TOUCH.ROTATE;
  controls.touches.TWO = TOUCH.DOLLY_PAN;

  // The model hangs from its own group, and the group is what turns while
  // the auto-rotation is on. Turning the model itself (instead of the camera)
  // means the picture stops as soon as the shopper pauses: no gesture
  // damping is left to coast.
  const pivot = new Group();
  scene.add(pivot);

  let radius = 0;
  let autoRotate = true;
  let visible = true;
  let ready = false;
  let disposed = false;
  let frame = 0;
  let previousTime = 0;

  const render = () => {
    if (disposed) return;
    renderer.render(scene, camera);
  };

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  };

  const observer =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(resize);
  if (observer && canvas.parentElement) observer.observe(canvas.parentElement);

  /**
   * The loop only draws when something changed.
   *
   * While the auto-rotation is on the model turns a little on every frame, so
   * the picture refreshes every frame. With the rotation paused the loop stays
   * silent until the shopper touches the view: the damping of the controls
   * reports for a few frames while it settles, and then nothing more is drawn.
   */
  const loop = (time = 0) => {
    if (disposed) return;
    frame = requestAnimationFrame(loop);
    if (!visible) return;

    const delta = previousTime ? Math.min((time - previousTime) / 1000, 0.1) : 0;
    previousTime = time;

    let changed = false;
    if (ready && autoRotate && delta) {
      pivot.rotation.y += delta * AUTO_ROTATE_SPEED;
      changed = true;
    }
    if (controls.update()) changed = true;
    if (changed) render();
  };
  frame = requestAnimationFrame(loop);

  const { loader, draco } = createLoader();
  loader.load(
    url,
    (gltf) => {
      if (disposed) return;
      const model = gltf.scene;

      // The frame is worked out once, from the bounding box of the model,
      // so a model of any size fills the canvas.
      const box = new Box3().setFromObject(model);
      if (!box.isEmpty()) {
        const center = box.getCenter(new Vector3());
        const size = box.getSize(new Vector3());
        radius = Math.max(size.x, size.y, size.z) / 2 || 1;

        model.position.set(-center.x, -center.y, -center.z);
        camera.position.set(0, size.y * 0.15, radius * 2.4);
        camera.near = radius / 100;
        camera.far = radius * 100;
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.minDistance = radius * MIN_DISTANCE_FACTOR;
        controls.maxDistance = radius * MAX_DISTANCE_FACTOR;
        controls.update();
      }

      pivot.add(model);
      ready = true;
      resize();
      render();
      onReady?.({ radius });
    },
    (event) => {
      if (!event || !event.total) return;
      onProgress?.(Math.min(100, (event.loaded / event.total) * 100));
    },
    (error) => {
      if (disposed) return;
      onError?.(
        error instanceof Error
          ? error
          : new Error(error?.message || "The 3D model could not be loaded"),
      );
    },
  );

  const zoom = (factor) => {
    if (!ready || !radius) return;
    const target = controls.target;
    const offset = camera.position.clone().sub(target);
    if (offset.lengthSq() === 0) return;

    const distance = offset.length() * factor;
    const clamped = MathUtils.clamp(
      distance,
      radius * MIN_DISTANCE_FACTOR,
      radius * MAX_DISTANCE_FACTOR,
    );
    camera.position
      .copy(target)
      .add(offset.normalize().multiplyScalar(clamped));
    controls.update();
    render();
  };

  const reset = () => {
    if (!ready || !radius) return;
    pivot.rotation.y = 0;
    camera.position.set(0, radius * 0.3, radius * 2.4);
    controls.target.set(0, 0, 0);
    controls.update();
    render();
  };

  return {
    setAutoRotate: (value) => {
      autoRotate = value;
    },
    setVisible: (value) => {
      visible = value;
    },
    zoom,
    reset,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      controls.dispose();
      draco.dispose();
      disposeModel(scene);
      renderer.dispose();
    },
  };
};

export default createThreeViewer;
