import express from "express";
import {
  deleteUser,
  getUser,
  loginUser,
  registerUser,
  updateUser,
} from "../controller/user/userController.js";
import {
  addClothes,
  getClothes,
  getClothesById,
  updateClothes,
  deleteClothes,
} from "../controller/clothes/clotheController.js";
import {
  adminMiddleware,
  authMiddleware,
  optionalAuthMiddleware,
} from "../middleware/authMiddleware.js";
import upload from "../middleware/upload.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { overviewData } from "../controller/overview/overview.js";
import {
  createPayment,
  listPayments,
} from "../controller/payment/paymentController.js";
import {
  listSubscribers,
  subscribeNewsletter,
} from "../controller/newsletter/newsletterController.js";

const routes = express.Router();

// Public — rate limited to slow down credential stuffing and signup spam.
routes.post(
  "/register",
  rateLimit({ key: "register", windowMs: 15 * 60_000, max: 10 }),
  registerUser,
);
routes.post(
  "/login",
  rateLimit({ key: "login", windowMs: 15 * 60_000, max: 10 }),
  loginUser,
);

// Public read
routes.get("/clothes", getClothes);
routes.get("/clothes/:id", getClothesById);

// Newsletter — public signup, admin listing
routes.post(
  "/newsletter",
  rateLimit({ key: "newsletter", windowMs: 60_000, max: 10 }),
  subscribeNewsletter,
);
routes.get(
  "/admin/subscribers",
  authMiddleware,
  adminMiddleware,
  listSubscribers,
);

// Admin only.
// Auth runs BEFORE the upload middleware so an unauthenticated request is
// rejected without its file ever being buffered.
routes.post(
  "/clothes",
  authMiddleware,
  adminMiddleware,
  upload.single("image"),
  addClothes,
);
routes.put(
  "/clothes/:id",
  authMiddleware,
  adminMiddleware,
  upload.single("image"),
  updateClothes,
);
routes.delete("/clothes/:id", authMiddleware, adminMiddleware, deleteClothes);
routes.get("/admin/users", authMiddleware, adminMiddleware, getUser);
routes.delete("/admin/user/:id", authMiddleware, adminMiddleware, deleteUser);
routes.put("/admin/user/:id", authMiddleware, adminMiddleware, updateUser);

routes.get(
  "/admin/overviewdata",
  authMiddleware,
  adminMiddleware,
  overviewData,
);

// Payments — guest checkout is allowed, admin listing is restricted
routes.post(
  "/payments",
  rateLimit({ key: "payments", windowMs: 60_000, max: 20 }),
  optionalAuthMiddleware,
  createPayment,
);
routes.get(
  "/admin/payments",
  authMiddleware,
  adminMiddleware,
  listPayments,
);

export default routes;
