/**
 * Storage for 3D models.
 *
 * The models are kept in the same Cloudinary account as the product images —
 * no second provider is introduced — but in a `raw` resource type, because a
 * glTF file is not an image and the image pipeline would try to process it.
 *
 * The public URL is what is stored on the product. The viewer never fetches
 * it directly: the API streams the file through `/clothes/:id/model3d`, so
 * the browser only ever talks to the API and the cross-origin rules of the
 * CDN do not matter.
 *
 * The id of the file is stored next to the URL, because Cloudinary removes a
 * file by its id and not by its URL.
 */
import cloudinary, { isCloudinaryConfigured } from "../config/cloudinary.js";

/** The folder every uploaded model is kept in. */
export const MODEL_FOLDER = "Products/Models";

/**
 * Uploads a model file to Cloudinary.
 *
 * @param {{ buffer: Buffer, originalname?: string }} file
 * @returns {Promise<{ url: string, publicId: string }>} the stored model
 */
export const uploadModel = (file) =>
  new Promise((resolve, reject) => {
    if (!isCloudinaryConfigured()) {
      reject(
        new Error(
          "Image storage is not configured, so the 3D model cannot be stored",
        ),
      );
      return;
    }

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: MODEL_FOLDER,
        resource_type: "raw",
        use_filename: true,
        unique_filename: true,
      },
      (error, uploaded) => {
        if (error) {
          reject(error);
          return;
        }
        if (!uploaded?.secure_url || !uploaded?.public_id) {
          reject(new Error("The 3D model could not be stored"));
          return;
        }
        resolve({ url: uploaded.secure_url, publicId: uploaded.public_id });
      },
    );

    stream.end(file.buffer);
  });

/**
 * Reads the Cloudinary id out of a stored URL.
 *
 * Models that were stored before the id was kept next to the URL can still be
 * removed: Cloudinary's URL carries the id, so it is read back from there.
 * The version segment of the URL is dropped, because it is not part of the id.
 *
 * @param {string} url
 * @returns {string} the id, or an empty string when the URL is not from us
 */
export const publicIdFromUrl = (url) => {
  const value = String(url || "").trim();
  if (!value) return "";
  if (!value.includes("res.cloudinary.com")) return "";

  const path = value.split("?")[0].split("#")[0];
  const marker = "/upload/";
  const index = path.indexOf(marker);
  if (index === -1) return "";

  let id = path.slice(index + marker.length);
  // The version (`v1234567890`) is part of the address, not of the id.
  id = id.replace(/^v\d+\//, "");
  return id;
};

/**
 * Removes a stored model from Cloudinary.
 *
 * A failure here is not fatal: the product record is updated either way, so
 * a model that cannot be deleted never blocks the admin.
 *
 * The file is addressed by its id. The id is the second argument of
 * `destroy`, the callback is the third and the options come after it.
 *
 * @param {string} publicId the Cloudinary id of the stored model
 * @returns {Promise<boolean>} whether the file was removed
 */
export const deleteModel = async (publicId) => {
  if (!publicId || !isCloudinaryConfigured()) return false;
  try {
    await new Promise((resolve, reject) => {
      cloudinary.uploader.destroy(
        publicId,
        (error, result) => {
          if (error) {
            reject(error);
            return;
          }
          resolve(result);
        },
        { resource_type: "raw", invalidate: true },
      );
    });
    return true;
  } catch {
    return false;
  }
};

export default { uploadModel, deleteModel, MODEL_FOLDER };
