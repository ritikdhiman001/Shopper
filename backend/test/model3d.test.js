/**
 * Tests for the 3D model handling.
 *
 * The viewer depends on three things being right: that a file which is not a
 * glTF model is refused before it is stored, that the API answers a product
 * without a model with a clean 404 instead of a broken stream, and that the
 * bytes are relayed with the right content type. These tests cover all three.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import express from "express";

import {
  ALLOWED_MODEL_TYPES,
  MAX_MODEL_BYTES,
  detectModelFormat,
  isSupportedModelName,
  modelExtension,
  validateModelFile,
  validateModelUrl,
} from "../src/lib/modelUploads.js";
import {
  createModelStreamHandler,
  modelContentType,
} from "../src/controller/clothes/model3dController.js";
import {
  uploadProduct,
  validateProductUpload,
} from "../src/middleware/upload.js";

/** The smallest valid GLB header: the magic number, version and length. */
const glbBytes = () => {
  const header = Buffer.from("glTF", "latin1");
  const rest = Buffer.alloc(16);
  rest.writeUInt32LE(2, 0); // version
  rest.writeUInt32LE(20, 4); // total length
  return Buffer.concat([header, rest]);
};

/** A minimal but valid glTF document. */
const gltfBytes = () =>
  Buffer.from(
    JSON.stringify({
      asset: { version: "2.0", generator: "test" },
      scenes: [{ nodes: [] }],
    }),
    "utf8",
  );

const modelFile = (overrides = {}) => ({
  originalname: "shoe.glb",
  mimetype: "model/gltf-binary",
  size: glbBytes().length,
  buffer: glbBytes(),
  ...overrides,
});

/**
 * A minimal Express-like response object.
 *
 * It is a real writable stream, because the handler pipes the model straight
 * into the response.
 */
const fakeResponse = () => {
  const stream = new PassThrough();
  const res = stream;
  res.statusCode = 200;
  res.headers = {};
  res.body = undefined;
  res.chunks = [];
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  res.setHeader = (name, value) => {
    res.headers[name.toLowerCase()] = value;
    return res;
  };
  stream.on("data", (chunk) => res.chunks.push(chunk));
  return res;
};

const fakeRequest = (id) => ({ params: { id } });

/** Waits until a piped response has finished. */
const drain = () => new Promise((resolve) => setImmediate(resolve));

describe("model file names", () => {
  it("reads the extension of a file name", () => {
    assert.equal(modelExtension("Shoe.GLB"), ".glb");
    assert.equal(modelExtension("shoe.gltf?v=2"), ".gltf");
    assert.equal(modelExtension("shoe"), "");
  });

  it("accepts only glTF containers", () => {
    assert.equal(isSupportedModelName("shoe.glb"), true);
    assert.equal(isSupportedModelName("shoe.gltf"), true);
    assert.equal(isSupportedModelName("shoe.obj"), false);
    assert.equal(isSupportedModelName("shoe.png"), false);
  });
});

describe("detectModelFormat", () => {
  it("recognises a GLB file from its magic number", () => {
    assert.equal(detectModelFormat(glbBytes()), "glb");
  });

  it("recognises a glTF file from its JSON body", () => {
    assert.equal(detectModelFormat(gltfBytes()), "gltf");
  });

  it("rejects anything else", () => {
    assert.equal(detectModelFormat(Buffer.from("not a model")), null);
    assert.equal(detectModelFormat(Buffer.from("{}")), null);
    assert.equal(detectModelFormat(Buffer.from("")), null);
    assert.equal(detectModelFormat(null), null);
  });
});

describe("validateModelFile", () => {
  it("accepts a valid GLB", () => {
    assert.equal(validateModelFile(modelFile()), null);
  });

  it("accepts a valid glTF document", () => {
    assert.equal(
      validateModelFile(
        modelFile({
          originalname: "shoe.gltf",
          mimetype: "model/gltf+json",
          buffer: gltfBytes(),
          size: gltfBytes().length,
        }),
      ),
      null,
    );
  });

  it("requires a file", () => {
    assert.match(validateModelFile(undefined), /choose a 3d model/i);
  });

  it("refuses an unsupported mime type", () => {
    assert.match(
      validateModelFile(modelFile({ mimetype: "application/zip" })),
      /only glb and gltf/i,
    );
  });

  it("refuses a file whose bytes are not a model", () => {
    assert.match(
      validateModelFile(modelFile({ buffer: Buffer.from("hello") })),
      /not a valid gltf model/i,
    );
  });

  it("refuses a model that is too large", () => {
    assert.match(
      validateModelFile(modelFile(), { maxBytes: 4 }),
      /too large/i,
    );
  });

  it("refuses a file whose declared type contradicts its bytes", () => {
    assert.match(
      validateModelFile(
        modelFile({
          originalname: "shoe.gltf",
          mimetype: "model/gltf+json",
          buffer: glbBytes(),
          size: glbBytes().length,
        }),
      ),
      /does not match the declared model type/i,
    );
  });

  it("allows the mime types it declares", () => {
    for (const type of ALLOWED_MODEL_TYPES) {
      assert.ok(type.includes("/"));
    }
  });
});

describe("validateModelUrl", () => {
  it("accepts an empty value", () => {
    assert.equal(validateModelUrl(""), null);
    assert.equal(validateModelUrl(undefined), null);
  });

  it("accepts a hosted glTF link", () => {
    assert.equal(validateModelUrl("https://cdn.example.com/shoe.glb"), null);
    assert.equal(validateModelUrl("https://cdn.example.com/shoe.gltf"), null);
  });

  it("refuses a link that is not a model", () => {
    assert.match(
      validateModelUrl("https://cdn.example.com/shoe.obj"),
      /\.glb or \.gltf/i,
    );
  });

  it("refuses a non http link", () => {
    assert.match(
      validateModelUrl("ftp://cdn.example.com/shoe.glb"),
      /http/i,
    );
  });

  it("refuses a value that is not a URL", () => {
    assert.match(validateModelUrl("not a url"), /valid model url/i);
  });
});

describe("modelContentType", () => {
  it("uses the glTF content types", () => {
    assert.equal(modelContentType("https://cdn.example.com/a.glb"), "model/gltf-binary");
    assert.equal(modelContentType("https://cdn.example.com/a.gltf"), "model/gltf+json");
  });

  it("ignores the query string", () => {
    assert.equal(
      modelContentType("https://cdn.example.com/a.glb?sig=1"),
      "model/gltf-binary",
    );
  });

  it("falls back to a binary type", () => {
    assert.equal(modelContentType("https://cdn.example.com/a"), "application/octet-stream");
  });

  it("uses the caller's fallback for an extensionless stored URL", () => {
    assert.equal(
      modelContentType("https://cdn.example.com/raw/upload/file_lgcckf", "model/gltf-binary"),
      "model/gltf-binary",
    );
  });
});

describe("createModelStreamHandler", () => {
  it("answers 404 when the product does not exist", async () => {
    const handler = createModelStreamHandler({
      lookupProduct: async () => null,
    });
    const res = fakeResponse();
    await handler(fakeRequest("missing"), res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
  });

  it("answers 404 when the product has no model", async () => {
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({ id: "p1", model3dUrl: null }),
    });
    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    assert.equal(res.statusCode, 404);
    assert.match(res.body.message, /no 3d model/i);
  });

  it("answers 500 when the lookup fails", async () => {
    const handler = createModelStreamHandler({
      lookupProduct: async () => {
        throw new Error("database is down");
      },
    });
    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    assert.equal(res.statusCode, 500);
  });

  it("answers 502 when the storage provider fails", async () => {
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl: "https://cdn.example.com/a.glb",
      }),
      fetchImpl: async () => {
        throw new Error("network is down");
      },
    });
    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    assert.equal(res.statusCode, 502);
  });

  it("answers 502 when the storage provider returns an error", async () => {
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl: "https://cdn.example.com/a.glb",
      }),
      fetchImpl: async () => ({ ok: false, body: null, headers: new Map() }),
    });
    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    assert.equal(res.statusCode, 502);
  });

  it("streams the model with the right content type", async () => {
    const bytes = glbBytes();
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl: "https://cdn.example.com/a.glb",
      }),
      fetchImpl: async () => ({
        ok: true,
        headers: new Map([["content-length", String(bytes.length)]]),
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(bytes));
            controller.close();
          },
        }),
      }),
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    await drain();

    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["content-type"], "model/gltf-binary");
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.ok(res.headers["cache-control"]);

    const streamed = Buffer.concat(res.chunks);
    assert.equal(streamed.toString("latin1", 0, 4), "glTF");
  });

  it("streams a stored model whose URL has no extension", async () => {
    // This is the shape Cloudinary returns for a `raw` upload, and the shape
    // that used to be refused with a 502 before the extension rule was lifted
    // from the fetch path.
    const bytes = glbBytes();
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl:
          "https://res.cloudinary.com/demo/raw/upload/v1/Products/Models/file_lgcckf",
      }),
      fetchImpl: async () => ({
        ok: true,
        headers: new Map([["content-length", String(bytes.length)]]),
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(bytes));
            controller.close();
          },
        }),
      }),
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    await drain();

    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["content-type"], "model/gltf-binary");
    const streamed = Buffer.concat(res.chunks);
    assert.equal(streamed.toString("latin1", 0, 4), "glTF");
  });
});

describe("model limits", () => {
  it("keeps the ceiling in step with the frontend", () => {
    assert.equal(MAX_MODEL_BYTES, 25 * 1024 * 1024);
  });
});

describe("the product upload middleware", () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = express();
    app.post(
      "/upload",
      uploadProduct.fields([
        { name: "image", maxCount: 1 },
        { name: "model3d", maxCount: 1 },
      ]),
      validateProductUpload(),
      (req, res) => {
        res.json({
          ok: true,
          hasImage: Boolean(req.files?.image?.[0]),
          hasModel: Boolean(req.files?.model3d?.[0]),
        });
      },
    );
    // A file the middleware refuses is answered by the error handler, not by
    // a crash, so the admin sees a readable message.
    app.use((error, req, res, next) => {
      res.status(error.status || 400).json({
        success: false,
        message: error.message,
      });
    });

    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  /** A tiny valid PNG, used as the product image in these requests. */
  const pngBytes = () =>
    Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52,
    ]);

  const post = async (parts) => {
    const form = new FormData();
    for (const part of parts) {
      form.append(part.field, new Blob([part.bytes], { type: part.type }), part.name);
    }
    return fetch(`${baseUrl}/upload`, { method: "POST", body: form });
  };

  it("accepts a product with an image and a model", async () => {
    const res = await post([
      { field: "image", name: "shoe.png", type: "image/png", bytes: pngBytes() },
      {
        field: "model3d",
        name: "shoe.glb",
        type: "model/gltf-binary",
        bytes: glbBytes(),
      },
    ]);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.hasImage, true);
    assert.equal(body.hasModel, true);
  });

  it("accepts a model that the browser sent without a type", async () => {
    const res = await post([
      { field: "image", name: "shoe.png", type: "image/png", bytes: pngBytes() },
      {
        field: "model3d",
        name: "shoe.glb",
        type: "application/octet-stream",
        bytes: glbBytes(),
      },
    ]);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.hasModel, true);
  });

  it("refuses a model whose bytes are not a model", async () => {
    const res = await post([
      { field: "image", name: "shoe.png", type: "image/png", bytes: pngBytes() },
      {
        field: "model3d",
        name: "shoe.glb",
        type: "model/gltf-binary",
        bytes: Buffer.from("not a model at all"),
      },
    ]);
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
  });

  it("refuses a file that is not a model at all", async () => {
    const res = await post([
      { field: "image", name: "shoe.png", type: "image/png", bytes: pngBytes() },
      {
        field: "model3d",
        name: "shoe.zip",
        type: "application/zip",
        bytes: Buffer.from("PK\u0003\u0004"),
      },
    ]);
    assert.equal(res.status, 400);
  });

  it("accepts a product with only an image", async () => {
    const res = await post([
      { field: "image", name: "shoe.png", type: "image/png", bytes: pngBytes() },
    ]);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.hasModel, false);
  });
});
