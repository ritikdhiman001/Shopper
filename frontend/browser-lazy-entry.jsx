import React from "react";
import { createRoot } from "react-dom/client";
import ProductExperience from "./src/Components/Product3D/ProductExperience.jsx";
import "./src/index.css";

const params = new URLSearchParams(window.location.search);
const hasModel = params.get("model") === "1";
const offset = Number(params.get("offset") || 0);

const product = {
  id: "p1",
  name: "Test product",
  has3dModel: hasModel,
  model3dUrl: hasModel ? "/triangle.glb" : null,
};

createRoot(document.getElementById("root")).render(
  <>
    <div style={{ height: offset }} />
    <div style={{ width: 400 }}>
      <ProductExperience
        product={product}
        renderPhoto={() => <img alt="photo" src="/vite.svg" />}
      />
    </div>
  </>,
);
