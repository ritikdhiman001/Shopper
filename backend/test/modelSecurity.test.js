/**
 * Security-focused tests for server-side model fetching.
 *
 * The API fetches a stored model URL on the shopper's behalf, so a model link
 * must never be able to point the server at its own network. These tests pin
 * down the private-address rules, the redirect re-validation, the content
 * length handling and the client-abort relay.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";

import {
  isFetchableModelUrl,
  isPrivateHost,
  isStreamableModelUrl,
  validateModelUrl,
} from "../src/lib/modelUploads.js";
import {
  createModelStreamHandler,
  MAX_MODEL_REDIRECTS,
} from "../src/controller/clothes/model3dController.js";

const glbBytes = () => {
  const header = Buffer.from("glTF", "latin1");
  const rest = Buffer.alloc(16);
  rest.writeUInt32LE(2, 0);
  rest.writeUInt32LE(20, 4);
  return Buffer.concat([header, rest]);
};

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

const drain = () => new Promise((resolve) => setImmediate(resolve));

/** A response whose body streams the given bytes and then closes. */
const okResponse = (bytes, headers = {}) => ({
  ok: true,
  status: 200,
  headers: new Map(Object.entries(headers)),
  body: new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(bytes));
      controller.close();
    },
  }),
});

/** A response whose body emits one chunk and never closes. */
const openResponse = (bytes, headers = {}) => {
  const state = { cancelled: false };
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(bytes));
    },
    cancel() {
      state.cancelled = true;
    },
  });
  return { response: { ok: true, status: 200, headers: new Map(Object.entries(headers)), body }, state };
};

const redirectResponse = (location) => ({
  ok: false,
  status: 302,
  headers: new Map([["location", location]]),
  body: null,
});

describe("isPrivateHost", () => {
  it("flags loopback and internal names", () => {
    for (const host of [
      "localhost",
      "api.localhost",
      "printer.local",
      "service.internal",
      "",
      "   ",
    ]) {
      assert.equal(isPrivateHost(host), true, host);
    }
  });

  it("flags loopback, private, link-local and metadata IPv4 ranges", () => {
    for (const host of [
      "127.0.0.1",
      "0.0.0.0",
      "10.0.0.5",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.10",
      "169.254.169.254",
      "100.64.0.1",
      "999.1.1.1",
    ]) {
      assert.equal(isPrivateHost(host), true, host);
    }
  });

  it("flags IPv6 loopback, unique-local and link-local", () => {
    for (const host of ["::1", "::", "[::1]", "fd00::1", "fe80::1", "fcab::1"]) {
      assert.equal(isPrivateHost(host), true, host);
    }
  });

  it("allows public hosts", () => {
    for (const host of [
      "cdn.example.com",
      "res.cloudinary.com",
      "8.8.8.8",
      "172.32.0.1",
      "192.169.0.1",
      "2606:4700:4700::1111",
    ]) {
      assert.equal(isPrivateHost(host), false, host);
    }
  });
});

describe("isFetchableModelUrl", () => {
  it("accepts a public glTF link", () => {
    assert.equal(isFetchableModelUrl("https://cdn.example.com/a.glb"), true);
    assert.equal(isFetchableModelUrl("http://cdn.example.com/a.gltf"), true);
  });

  it("rejects private hosts", () => {
    assert.equal(isFetchableModelUrl("http://127.0.0.1/a.glb"), false);
    assert.equal(isFetchableModelUrl("http://localhost/a.glb"), false);
    assert.equal(isFetchableModelUrl("http://169.254.169.254/a.glb"), false);
  });

  it("rejects other protocols and non-model paths", () => {
    assert.equal(isFetchableModelUrl("ftp://cdn.example.com/a.glb"), false);
    assert.equal(isFetchableModelUrl("file:///etc/passwd"), false);
    assert.equal(isFetchableModelUrl("https://cdn.example.com/a.obj"), false);
    assert.equal(isFetchableModelUrl("not a url"), false);
    assert.equal(isFetchableModelUrl(""), false);
  });
});

describe("isStreamableModelUrl", () => {
  it("accepts a stored link without a file extension", () => {
    // Cloudinary keeps a `raw` upload under the name it picks, and a valid
    // GLB can be stored as `.../Products/Models/file_lgcckf` with no `.glb`.
    assert.equal(
      isStreamableModelUrl(
        "https://res.cloudinary.com/demo/raw/upload/v1/Products/Models/file_lgcckf",
      ),
      true,
    );
    assert.equal(isStreamableModelUrl("https://cdn.example.com/a.glb"), true);
  });

  it("still rejects private hosts and other protocols", () => {
    assert.equal(isStreamableModelUrl("http://127.0.0.1/file"), false);
    assert.equal(isStreamableModelUrl("http://localhost/file"), false);
    assert.equal(isStreamableModelUrl("file:///etc/passwd"), false);
    assert.equal(isStreamableModelUrl("not a url"), false);
    assert.equal(isStreamableModelUrl(""), false);
  });
});

describe("validateModelUrl private host", () => {
  it("refuses a private host", () => {
    for (const url of [
      "http://127.0.0.1/a.glb",
      "http://localhost/a.glb",
      "http://169.254.169.254/a.glb",
      "http://10.0.0.1/a.glb",
    ]) {
      assert.match(validateModelUrl(url), /public host/i, url);
    }
  });
});

describe("createModelStreamHandler redirects", () => {
  it("follows a redirect and streams the final model", async () => {
    const bytes = glbBytes();
    const calls = [];
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl: "https://cdn.example.com/a.glb",
      }),
      fetchImpl: async (url) => {
        calls.push(url);
        if (calls.length === 1) {
          return redirectResponse("https://cdn2.example.com/final.glb");
        }
        return okResponse(bytes, { "content-length": String(bytes.length) });
      },
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    await drain();

    assert.equal(res.statusCode, 200);
    assert.equal(calls.length, 2);
    assert.equal(calls[1], "https://cdn2.example.com/final.glb");
    assert.equal(Buffer.concat(res.chunks).toString("latin1", 0, 4), "glTF");
  });

  it("refuses a redirect that points at a private host", async () => {
    let callCount = 0;
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl: "https://cdn.example.com/a.glb",
      }),
      fetchImpl: async () => {
        callCount += 1;
        return redirectResponse("http://169.254.169.254/latest/meta-data");
      },
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);

    assert.equal(res.statusCode, 502);
    assert.equal(callCount, 1);
  });

  it("gives up after the redirect limit", async () => {
    let callCount = 0;
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl: "https://cdn.example.com/a.glb",
      }),
      fetchImpl: async () => {
        callCount += 1;
        return redirectResponse(`https://cdn.example.com/hop-${callCount}.glb`);
      },
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);

    assert.equal(res.statusCode, 502);
    assert.equal(callCount, MAX_MODEL_REDIRECTS + 1);
  });

  it("refuses a redirect without a location", async () => {
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl: "https://cdn.example.com/a.glb",
      }),
      fetchImpl: async () => ({
        ok: false,
        status: 302,
        headers: new Map(),
        body: null,
      }),
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    assert.equal(res.statusCode, 502);
  });
});

describe("createModelStreamHandler content length", () => {
  const product = async () => ({
    id: "p1",
    model3dUrl: "https://cdn.example.com/a.glb",
  });

  it("passes the length through for an untouched body", async () => {
    const bytes = glbBytes();
    const handler = createModelStreamHandler({
      lookupProduct: product,
      fetchImpl: async () => okResponse(bytes, { "content-length": "20" }),
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    await drain();

    assert.equal(res.headers["content-length"], "20");
  });

  it("drops the length when the body is compressed", async () => {
    const bytes = glbBytes();
    const handler = createModelStreamHandler({
      lookupProduct: product,
      fetchImpl: async () =>
        okResponse(bytes, {
          "content-length": "20",
          "content-encoding": "gzip",
        }),
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    await drain();

    assert.equal(res.headers["content-length"], undefined);
  });

  it("keeps the length for an identity encoding", async () => {
    const bytes = glbBytes();
    const handler = createModelStreamHandler({
      lookupProduct: product,
      fetchImpl: async () =>
        okResponse(bytes, {
          "content-length": "20",
          "content-encoding": "identity",
        }),
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    await drain();

    assert.equal(res.headers["content-length"], "20");
  });
});

describe("createModelStreamHandler client abort", () => {
  it("cancels the upstream body when the client disconnects", async () => {
    const { response, state } = openResponse(glbBytes(), {
      "content-length": "20",
    });
    const handler = createModelStreamHandler({
      lookupProduct: async () => ({
        id: "p1",
        model3dUrl: "https://cdn.example.com/a.glb",
      }),
      fetchImpl: async () => response,
    });

    const res = fakeResponse();
    await handler(fakeRequest("p1"), res);
    await drain();

    // The shopper leaves before the model finishes: the relay must stop
    // pulling bytes from the storage provider.
    res.emit("close");
    await drain();

    assert.equal(state.cancelled, true);
  });
});
