/**
 * Runtime harness: checks the 3D helpers and renders the product media
 * wrapper.
 *
 * The viewer itself needs WebGL, so it is not rendered here — it is only
 * loaded, lazily, once a shopper with a model reaches the media area. What is
 * checked is the part around it: the helpers that decide whether a model can
 * be shown, and the wrapper that keeps the photographs as the fallback.
 */
import { renderToString } from "react-dom/server";

import {
  MODEL_EXTENSIONS,
  has3dModel,
  isCompactDevice,
  isSupportedModelUrl,
  modelExtension,
  modelStreamPath,
  modelStreamUrl,
} from "../../src/lib/model3d";
import ProductExperience from "../../src/Components/Product3D/ProductExperience";

const failures = [];
const results = [];

const check = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    failures.push({ name, error: error.message });
  }
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const assertEqual = (actual, expected, message) => {
  if (actual !== expected) {
    throw new Error(`${message} (expected ${expected}, got ${actual})`);
  }
};

check("model extension ignores the query string", () => {
  assertEqual(modelExtension("https://cdn.example.com/a.glb?sig=1"), ".glb", "extension");
});

check("only glTF containers are supported", () => {
  assertEqual(MODEL_EXTENSIONS.join(","), ".glb,.gltf", "extensions");
  assert(isSupportedModelUrl("https://cdn.example.com/a.glb"), "glb is supported");
  assert(isSupportedModelUrl("https://cdn.example.com/a.gltf"), "gltf is supported");
  assert(!isSupportedModelUrl("https://cdn.example.com/a.obj"), "obj is not supported");
});

check("a URL without an extension is tried anyway", () => {
  assert(isSupportedModelUrl("https://cdn.example.com/model"), "unknown extension is allowed");
});

check("the model flag follows the product", () => {
  assert(!has3dModel(null), "no product");
  assert(!has3dModel({}), "no model");
  assert(has3dModel({ has3dModel: true }), "flagged");
  assert(has3dModel({ model3dUrl: "https://cdn.example.com/a.glb" }), "url present");
});

check("the model is streamed through the API", () => {
  assertEqual(modelStreamPath("abc"), "/clothes/abc/model3d", "path");
  assert(
    modelStreamUrl("abc").endsWith("/api/clothes/abc/model3d"),
    "url",
  );
  assertEqual(modelStreamPath("a b"), "/clothes/a%20b/model3d", "escaped path");
});

check("compact devices are detected", () => {
  assert(isCompactDevice(375), "phone");
  assert(!isCompactDevice(1440), "desktop");
});

const render = (product) =>
  renderToString(
    <ProductExperience
      product={product}
      renderPhoto={() => <div data-testid="photo">photograph</div>}
    />,
  );

check("a product without a model shows only its photograph", () => {
  const html = render({ id: "p1", name: "Tee", has3dModel: false });
  assert(html.includes("photograph"), "the photograph is rendered");
  assert(!html.includes("3D view"), "no 3D tab");
});

check("a product with a model offers both views", () => {
  const html = render({
    id: "p2",
    name: "Sneaker",
    has3dModel: true,
    model3dUrl: "https://cdn.example.com/a.glb",
  });
  assert(html.includes("3D view"), "the 3D tab is shown");
  assert(html.includes("Photos"), "the photo tab is shown");
});

check("an unsupported model falls back to the photographs", () => {
  const html = render({
    id: "p3",
    name: "Sneaker",
    has3dModel: true,
    model3dUrl: "https://cdn.example.com/a.obj",
  });
  assert(html.includes("photograph"), "the photograph is rendered");
  assert(!html.includes("3D view"), "no 3D tab");
  assert(
    html.includes("cannot open"),
    "the shopper is told why",
  );
});

for (const result of results) {
  console.log(`  ${result.ok ? "ok  " : "FAIL"} ${result.name}`);
}

if (failures.length) {
  for (const failure of failures) {
    console.error(`  ${failure.name}: ${failure.error}`);
  }
  process.exit(1);
}
console.log(`\n${results.length}/${results.length} checks passed`);
