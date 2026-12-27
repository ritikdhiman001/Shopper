/**
 * Tests for the admin-side 3D model rules.
 *
 * The browser refuses a file before it is sent, so the shopper never sees a
 * failed upload. These tests pin down the two rules the studio relies on: only
 * glTF containers are accepted, and a file has to fit inside the size limit.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  MAX_MODEL_BYTES,
  MODEL_EXTENSIONS,
  modelExtension,
  validateModelFile,
} from "../src/lib/modelUpload.js";

const file = (name, size) => ({ name, size });

describe("model file names", () => {
  it("reads the extension of a file name", () => {
    assert.equal(modelExtension("Shoe.GLB"), ".glb");
    assert.equal(modelExtension("shoe.gltf"), ".gltf");
    assert.equal(modelExtension("shoe"), "");
  });

  it("only allows the glTF containers", () => {
    assert.deepEqual(MODEL_EXTENSIONS, [".glb", ".gltf"]);
  });
});

describe("validateModelFile", () => {
  it("accepts a GLB file", () => {
    assert.equal(validateModelFile(file("shoe.glb", 1024)), null);
  });

  it("accepts a glTF file", () => {
    assert.equal(validateModelFile(file("shoe.gltf", 1024)), null);
  });

  it("requires a file", () => {
    assert.match(validateModelFile(null), /choose a 3d model/i);
  });

  it("refuses another format", () => {
    assert.match(
      validateModelFile(file("shoe.obj", 1024)),
      /only \.glb and \.gltf/i,
    );
  });

  it("refuses an empty file", () => {
    assert.match(validateModelFile(file("shoe.glb", 0)), /empty/i);
  });

  it("refuses a file above the limit", () => {
    assert.match(
      validateModelFile(file("shoe.glb", MAX_MODEL_BYTES + 1)),
      /too large/i,
    );
  });
});
