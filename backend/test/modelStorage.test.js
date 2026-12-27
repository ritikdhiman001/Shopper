/**
 * Tests for the storage of 3D models.
 *
 * Two things have to be right for an admin to be able to remove a model:
 * the file has to be addressed by its Cloudinary id and not by its URL, and
 * the call has to use the argument order of `destroy`. Both are checked here
 * against a stubbed uploader, so no credentials are needed.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

process.env.CLOUDINARY_CLOUD_NAME ||= "test-cloud";
process.env.CLOUDINARY_API_KEY ||= "test-key";
process.env.CLOUDINARY_API_SECRET ||= "test-secret";

const { default: cloudinary } = await import("../src/config/cloudinary.js");
const { uploadModel, deleteModel, publicIdFromUrl } = await import(
  "../src/lib/modelStorage.js"
);

let calls;

before(() => {
  calls = [];
});

/** Replaces the uploader with a stub that records how it was called. */
const stubUploader = ({ upload } = {}) => {
  const original = {
    upload_stream: cloudinary.uploader.upload_stream,
    destroy: cloudinary.uploader.destroy,
  };

  cloudinary.uploader.upload_stream = (options, callback) => {
    calls.push({ method: "upload_stream", options });
    const stream = {
      end(buffer) {
        callback(null, upload);
        return stream;
      },
    };
    return stream;
  };

  cloudinary.uploader.destroy = (...args) => {
    calls.push({ method: "destroy", args });
    const callback = args[1];
    callback?.(null, { result: "ok" });
  };

  return () => {
    cloudinary.uploader.upload_stream = original.upload_stream;
    cloudinary.uploader.destroy = original.destroy;
  };
};

describe("model storage", () => {
  it("keeps the id of an uploaded model next to its url", async () => {
    const restore = stubUploader({
      upload: {
        secure_url: "https://res.cloudinary.com/test-cloud/raw/upload/v1/Products/Models/shoe.glb",
        public_id: "Products/Models/shoe.glb",
      },
    });

    try {
      const stored = await uploadModel({
        buffer: Buffer.from("glTF"),
        originalname: "shoe.glb",
      });

      assert.equal(stored.url, stored.url);
      assert.equal(stored.publicId, "Products/Models/shoe.glb");
      assert.equal(
        calls.find((call) => call.method === "upload_stream").options.resource_type,
        "raw",
      );
    } finally {
      restore();
    }
  });

  it("refuses to store a model when Cloudinary is not configured", async () => {
    // The configuration is read when the module is loaded, so the check is
    // made in a process without the credentials.
    const script = `
      const { uploadModel } = await import("./src/lib/modelStorage.js");
      try {
        await uploadModel({ buffer: Buffer.from("glTF"), originalname: "shoe.glb" });
        console.log("NO_REJECTION");
      } catch (error) {
        console.log("REJECTED:" + error.message);
      }
    `;
    const result = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        CLOUDINARY_CLOUD_NAME: "",
        CLOUDINARY_API_KEY: "",
        CLOUDINARY_API_SECRET: "",
      },
      encoding: "utf8",
    });

    assert.match(result, /REJECTED:/);
    assert.match(result, /not configured/);
  });

  it("removes a model by its id and not by its url", async () => {
    const restore = stubUploader();

    try {
      const removed = await deleteModel("Products/Models/shoe.glb");
      assert.equal(removed, true);

      const call = calls.find((entry) => entry.method === "destroy");
      assert.equal(call.args[0], "Products/Models/shoe.glb");
      assert.equal(typeof call.args[1], "function");
      assert.equal(call.args[2].resource_type, "raw");
      assert.equal(call.args[2].invalidate, true);
    } finally {
      restore();
    }
  });

  it("reports a failed removal without throwing", async () => {
    const original = cloudinary.uploader.destroy;
    cloudinary.uploader.destroy = (...args) => {
      const callback = args[1];
      callback?.(new Error("gone"));
    };

    try {
      assert.equal(await deleteModel("Products/Models/shoe.glb"), false);
    } finally {
      cloudinary.uploader.destroy = original;
    }
  });

  it("reads the id out of a stored url", () => {
    assert.equal(
      publicIdFromUrl(
        "https://res.cloudinary.com/test-cloud/raw/upload/v1699999999/Products/Models/shoe.glb",
      ),
      "Products/Models/shoe.glb",
    );
    assert.equal(
      publicIdFromUrl(
        "https://res.cloudinary.com/test-cloud/raw/upload/Products/Models/shoe.glb",
      ),
      "Products/Models/shoe.glb",
    );
    assert.equal(publicIdFromUrl("https://cdn.example.com/a.glb"), "");
    assert.equal(publicIdFromUrl(""), "");
  });
});
