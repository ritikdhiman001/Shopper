import prisma from "../../../PrismaClient.js";
import { sendServerError } from "../../lib/errors.js";
import { notify } from "../../lib/notifications.js";
import { queueAdminNewReview } from "../../lib/email/events.js";
import { summariseRatings } from "../../lib/ratings.js";
import cloudinary from "../../config/cloudinary.js";

const MAX_IMAGES = 3;
const MAX_COMMENT = 2000;
const MAX_TITLE = 120;
const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;
const ADMIN_LIMIT = 20;

const REVIEW_STATUSES = ["PENDING", "APPROVED", "REJECTED"];

const SORT_ORDERS = {
  newest: { createdAt: "desc" },
  oldest: { createdAt: "asc" },
  highest: [{ rating: "desc" }, { createdAt: "desc" }],
  lowest: [{ rating: "asc" }, { createdAt: "desc" }],
};

const uploadReviewImage = (file) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "Reviews" },
      (error, uploadedImage) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(uploadedImage);
      },
    );
    stream.end(file.buffer);
  });

const uploadReviewImages = async (files = []) => {
  const uploaded = [];
  for (const file of files) {
    const image = await uploadReviewImage(file);
    uploaded.push(image.secure_url);
  }
  return uploaded;
};

export const validateReview = ({ rating, title, comment }) => {
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return "Rating must be a whole number from 1 to 5";
  }

  const text = String(comment ?? "").trim();
  if (text.length < 5) {
    return "Please write at least a few words about the product";
  }
  if (text.length > MAX_COMMENT) {
    return `Reviews cannot be longer than ${MAX_COMMENT} characters`;
  }

  const heading = String(title ?? "").trim();
  if (heading.length > MAX_TITLE) {
    return `Title cannot be longer than ${MAX_TITLE} characters`;
  }

  return null;
};

const parsePositiveInt = (value, fallback) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
};

/** Keeps only image URLs that already belong to the review. */
const keepExistingImages = (value, current = []) => {
  let list = value;
  if (typeof value === "string") {
    try {
      list = JSON.parse(value);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  const allowed = new Set(current);
  return list.filter((url) => allowed.has(url)).slice(0, MAX_IMAGES);
};

const publicAuthor = (name) => {
  const first = String(name || "").trim().split(/\s+/)[0];
  return first || "Shopper";
};

const toPublicReview = (review) => ({
  id: review.id,
  rating: review.rating,
  title: review.title || "",
  comment: review.comment,
  images: review.images || [],
  status: review.status,
  createdAt: review.createdAt,
  updatedAt: review.updatedAt,
  author: publicAuthor(review.user?.name),
});

/** Public: approved reviews for one product, newest first by default. */
export const listProductReviews = async (req, res) => {
  try {
    const { id: productId } = req.params;
    const { sort = "newest", rating, page: pageQuery } = req.query;

    const orderBy = SORT_ORDERS[sort];
    if (!orderBy) {
      return res.status(400).json({
        success: false,
        message: "Sort must be newest, oldest, highest or lowest",
      });
    }

    const stars =
      rating === undefined || rating === "" ? null : Number(rating);
    if (stars !== null && (!Number.isInteger(stars) || stars < 1 || stars > 5)) {
      return res.status(400).json({
        success: false,
        message: "Rating filter must be a whole number from 1 to 5",
      });
    }

    const page = parsePositiveInt(pageQuery, 1);
    const limit = Math.min(parsePositiveInt(req.query.limit, DEFAULT_LIMIT), MAX_LIMIT);

    const product = await prisma.clothes.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const where = {
      productId,
      status: "APPROVED",
      ...(stars ? { rating: stars } : {}),
    };

    const [rows, total, ratingRows] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: { user: { select: { id: true, name: true } } },
      }),
      prisma.review.count({ where }),
      prisma.review.findMany({
        where: { productId, status: "APPROVED" },
        select: { rating: true },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: rows.map(toPublicReview),
      summary: summariseRatings(ratingRows),
      pagination: {
        page,
        limit,
        total,
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    return sendServerError(res, error, "Could not load reviews");
  }
};

/** Private: the signed-in customer's own review for a product, if any. */
export const getMyReview = async (req, res) => {
  try {
    const productId = String(req.query.productId || "").trim();
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Product id is required",
      });
    }

    const review = await prisma.review.findUnique({
      where: {
        userId_productId: { userId: String(req.user.id), productId },
      },
      include: { user: { select: { id: true, name: true } } },
    });

    res.status(200).json({
      success: true,
      data: review ? toPublicReview(review) : null,
    });
  } catch (error) {
    return sendServerError(res, error, "Could not load your review");
  }
};

export const createReview = async (req, res) => {
  try {
    const { id: productId } = req.params;
    const { rating, title, comment } = req.body;

    const invalid = validateReview({ rating, title, comment });
    if (invalid) {
      return res.status(400).json({ success: false, message: invalid });
    }

    const product = await prisma.clothes.findUnique({
      where: { id: productId },
      select: { id: true, name: true },
    });
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const images = await uploadReviewImages(req.files || []);

    const review = await prisma.review.create({
      data: {
        rating: Number(rating),
        title: String(title ?? "").trim() || null,
        comment: String(comment).trim(),
        images,
        userId: String(req.user.id),
        productId,
      },
      include: { user: { select: { id: true, name: true } } },
    });

    await notify({
      type: "NEW_REVIEW",
      title: "New product review",
      message: `${publicAuthor(review.user?.name)} left a ${review.rating}-star review on ${product.name || "a product"}.`,
      link: "/admin/reviews",
      data: { reviewId: review.id, productId, rating: review.rating },
      dedupeKey: `review:${review.id}`,
    });

    await queueAdminNewReview(review, product);

    res.status(201).json({
      success: true,
      message: "Thanks! Your review is live.",
      data: toPublicReview(review),
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "You have already reviewed this product. Edit your review instead.",
      });
    }
    if (error.code === "P2003") {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }
    return sendServerError(res, error, "Could not save your review");
  }
};

export const updateReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, title, comment } = req.body;

    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }
    if (existing.userId !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own review",
      });
    }

    const invalid = validateReview({ rating, title, comment });
    if (invalid) {
      return res.status(400).json({ success: false, message: invalid });
    }

    const kept =
      req.body.images === undefined
        ? existing.images || []
        : keepExistingImages(req.body.images, existing.images || []);
    const uploaded = await uploadReviewImages(req.files || []);
    const images = [...kept, ...uploaded].slice(0, MAX_IMAGES);

    const review = await prisma.review.update({
      where: { id },
      data: {
        rating: Number(rating),
        title: String(title ?? "").trim() || null,
        comment: String(comment).trim(),
        images,
        // An edited review that was hidden goes back into the queue.
        ...(existing.status === "REJECTED" ? { status: "PENDING" } : {}),
      },
      include: { user: { select: { id: true, name: true } } },
    });

    res.status(200).json({
      success: true,
      message: "Your review was updated",
      data: toPublicReview(review),
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }
    return sendServerError(res, error, "Could not update your review");
  }
};

export const deleteReview = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }

    const isOwner = existing.userId === String(req.user.id);
    if (!isOwner && req.user.role !== "ADMIN") {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own review",
      });
    }

    await prisma.review.delete({ where: { id } });

    res.status(200).json({
      success: true,
      message: "Review deleted",
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }
    return sendServerError(res, error, "Could not delete the review");
  }
};

/** Admin: every review, optionally filtered by status, star rating or text. */
export const listAllReviews = async (req, res) => {
  try {
    const { status, rating, q } = req.query;

    if (status && !REVIEW_STATUSES.includes(String(status))) {
      return res.status(400).json({
        success: false,
        message: "Status must be PENDING, APPROVED or REJECTED",
      });
    }

    const stars = rating === undefined || rating === "" ? null : Number(rating);
    if (stars !== null && (!Number.isInteger(stars) || stars < 1 || stars > 5)) {
      return res.status(400).json({
        success: false,
        message: "Rating filter must be a whole number from 1 to 5",
      });
    }

    const page = parsePositiveInt(req.query.page, 1);
    const limit = Math.min(parsePositiveInt(req.query.limit, ADMIN_LIMIT), 50);
    const search = String(q || "").trim();

    const where = {
      ...(status ? { status: String(status) } : {}),
      ...(stars ? { rating: stars } : {}),
      ...(search
        ? {
            OR: [
              { comment: { contains: search, mode: "insensitive" } },
              { title: { contains: search, mode: "insensitive" } },
              { product: { name: { contains: search, mode: "insensitive" } } },
              { user: { name: { contains: search, mode: "insensitive" } } },
              { user: { email: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, name: true, email: true } },
          product: { select: { id: true, name: true, image: true } },
        },
      }),
      prisma.review.count({ where }),
    ]);

    res.status(200).json({
      success: true,
      data: rows.map((review) => ({
        ...toPublicReview(review),
        status: review.status,
        customer: {
          id: review.user?.id,
          name: review.user?.name,
          email: review.user?.email,
        },
        product: review.product
          ? {
              id: review.product.id,
              name: review.product.name,
              image: review.product.image,
            }
          : null,
      })),
      pagination: {
        page,
        limit,
        total,
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    return sendServerError(res, error, "Could not load reviews");
  }
};

/** Admin: publish, hide or re-queue a review. */
export const moderateReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!REVIEW_STATUSES.includes(String(status))) {
      return res.status(400).json({
        success: false,
        message: "Status must be PENDING, APPROVED or REJECTED",
      });
    }

    const review = await prisma.review.update({
      where: { id },
      data: { status: String(status) },
    });

    res.status(200).json({
      success: true,
      message: `Review marked ${String(status).toLowerCase()}`,
      data: { id: review.id, status: review.status },
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }
    return sendServerError(res, error, "Could not update the review");
  }
};
