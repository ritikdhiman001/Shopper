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
 */
import cloudinary, { isCloudinaryConfigured } from "../config/cloudinary.js";

/** The folder every uploaded model is kept in. */
export const MODEL_FOLDER = "Products/Models";

/**
 * Uploads a model file to Cloudinary.
 *
 * @param {{ buffer: Buffer, originalname?: string }} file
 * @returns {Promise<string>} the secure URL of the stored model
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
        if (!uploaded?.secure_url) {
          reject(new Error("The 3D model could not be stored"));
          return;
        }
        resolve(uploaded.secure_url);
      },
    );

    stream.end(file.buffer);
  });

/**
 * Removes a stored model from Cloudinary.
 *
 * A failure here is not fatal: the product record is updated either way, so
 * a model that cannot be deleted never blocks the admin.
 *
 * @param {string} url
 * @returns {Promise<boolean>} whether the file was removed
 */
export const deleteModel = async (url) => {
  if (!url || !isCloudinaryConfigured()) return false;
  try {
    await cloudinary.uploader.destroy(url, { resource_type: "raw", invalidate: true });
    return true;
  } catch {
    return false;
  }
};

export default { uploadModel, deleteModel, MODEL_FOLDER };
