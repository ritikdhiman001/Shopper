const CLOUDINARY = "res.cloudinary.com";

/**
 * Lazily optimize Cloudinary-hosted images (auto format + quality + width).
 * Non-Cloudinary URLs are returned untouched.
 */
export const optimizeImage = (url, width = 600) => {
  if (!url || typeof url !== "string") return "";
  if (!url.includes(CLOUDINARY)) return url;

  const transform = `f_auto,q_auto:eco,c_limit,w_${width}`;
  return url.replace("/image/upload/", `/image/upload/${transform}/`);
};

export const srcSet = (url, widths = [400, 800, 1200]) => {
  if (!url || !url.includes(CLOUDINARY)) return undefined;
  return widths.map((w) => `${optimizeImage(url, w)} ${w}w`).join(", ");
};
