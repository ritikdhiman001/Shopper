import React from "react";
import { createRoot } from "react-dom/client";
import ProductViewer3D from "./src/Components/Product3D/ProductViewer3D.jsx";
import "./src/index.css";

const url = new URLSearchParams(window.location.search).get("url") || "/triangle.glb";

createRoot(document.getElementById("root")).render(
  <div style={{ padding: 20 }}>
    <ProductViewer3D url={url} productName="Test triangle" className="aspect-[4/5] w-full" />
  </div>,
);
