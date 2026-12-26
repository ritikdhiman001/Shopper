import express from "express";
import {
  deleteUser,
  getUser,
  loginUser,
  registerUser,
  updateUser,
} from "../controller/user/userController.js";
import {
  changeMyPassword,
  createMyAddress,
  deleteMyAddress,
  getMyProfile,
  listMyAddresses,
  setDefaultMyAddress,
  updateMyAddress,
  updateMyProfile,
  uploadMyAvatar,
} from "../controller/user/profileController.js";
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
import { getAnalytics } from "../controller/analytics/analyticsController.js";
import {
  createPayment,
  listPayments,
} from "../controller/payment/paymentController.js";
import {
  createRazorpayOrder,
  getRazorpayConfig,
  razorpayWebhook,
  verifyRazorpayPayment,
} from "../controller/payment/razorpayController.js";
import {
  listSubscribers,
  subscribeNewsletter,
} from "../controller/newsletter/newsletterController.js";
import {
  createReview,
  deleteReview,
  getMyReview,
  listAllReviews,
  listProductReviews,
  moderateReview,
  updateReview,
} from "../controller/review/reviewController.js";
import {
  searchProducts,
  searchSuggestions,
} from "../controller/search/searchController.js";
import {
  clearNotifications,
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  unreadNotificationCount,
  updateNotification,
} from "../controller/notifications/notificationController.js";
import {
  getAdminOrder,
  getMyOrder,
  listAdminOrders,
  listMyOrders,
  trackOrder,
  updateOrderShipment,
  updateOrderStatus,
} from "../controller/order/orderController.js";
import {
  chat,
  chatHealth,
  chatStream,
} from "../controller/ai/chatController.js";
import {
  createKnowledgeDocument,
  deleteKnowledgeDocument,
  getKnowledgeDocument,
  listKnowledgeDocuments,
  searchKnowledgeDocuments,
  updateKnowledgeDocument,
} from "../controller/knowledge/knowledgeController.js";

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

// Customer profile — self-service only. Every route is scoped to the id in the
// verified token; a shopper can never read or edit another account, and the
// editable fields are whitelisted on the server.
routes.get("/profile", authMiddleware, getMyProfile);
routes.put(
  "/profile",
  authMiddleware,
  rateLimit({ key: "profile-update", windowMs: 60_000, max: 30 }),
  updateMyProfile,
);
routes.put(
  "/profile/password",
  authMiddleware,
  rateLimit({ key: "profile-password", windowMs: 15 * 60_000, max: 10 }),
  changeMyPassword,
);
routes.post(
  "/profile/avatar",
  authMiddleware,
  rateLimit({ key: "profile-avatar", windowMs: 60_000, max: 10 }),
  upload.single("avatar"),
  uploadMyAvatar,
);
routes.get("/profile/addresses", authMiddleware, listMyAddresses);
routes.post(
  "/profile/addresses",
  authMiddleware,
  rateLimit({ key: "address-write", windowMs: 60_000, max: 30 }),
  createMyAddress,
);
routes.put(
  "/profile/addresses/:id/default",
  authMiddleware,
  setDefaultMyAddress,
);
routes.put("/profile/addresses/:id", authMiddleware, updateMyAddress);
routes.delete("/profile/addresses/:id", authMiddleware, deleteMyAddress);

// Public read
routes.get("/clothes", getClothes);
routes.get("/clothes/:id", getClothesById);

// Search — suggestions are served from the same indexes as the results.
routes.get(
  "/search/suggestions",
  rateLimit({ key: "search-suggest", windowMs: 60_000, max: 120 }),
  searchSuggestions,
);
routes.get(
  "/search",
  rateLimit({ key: "search", windowMs: 60_000, max: 90 }),
  searchProducts,
);

// Reviews — approved reviews are public; writing one needs a session.
routes.get("/clothes/:id/reviews", listProductReviews);
routes.get("/reviews/mine", authMiddleware, getMyReview);
routes.post(
  "/clothes/:id/reviews",
  authMiddleware,
  rateLimit({ key: "review-create", windowMs: 60_000, max: 10 }),
  upload.array("images", 3),
  createReview,
);
routes.put(
  "/reviews/:id",
  authMiddleware,
  rateLimit({ key: "review-edit", windowMs: 60_000, max: 20 }),
  upload.array("images", 3),
  updateReview,
);
routes.delete("/reviews/:id", authMiddleware, deleteReview);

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

// Admin notification centre.
routes.get(
  "/admin/notifications",
  authMiddleware,
  adminMiddleware,
  listNotifications,
);
routes.get(
  "/admin/notifications/unread-count",
  authMiddleware,
  adminMiddleware,
  unreadNotificationCount,
);
routes.put(
  "/admin/notifications/read-all",
  authMiddleware,
  adminMiddleware,
  markAllNotificationsRead,
);
routes.delete(
  "/admin/notifications",
  authMiddleware,
  adminMiddleware,
  clearNotifications,
);
routes.put(
  "/admin/notifications/:id",
  authMiddleware,
  adminMiddleware,
  updateNotification,
);
routes.delete(
  "/admin/notifications/:id",
  authMiddleware,
  adminMiddleware,
  deleteNotification,
);

routes.get(
  "/admin/overviewdata",
  authMiddleware,
  adminMiddleware,
  overviewData,
);

// Sales analytics — aggregated from real payments only.
routes.get(
  "/admin/analytics",
  authMiddleware,
  adminMiddleware,
  getAnalytics,
);

// Review moderation.
routes.get(
  "/admin/reviews",
  authMiddleware,
  adminMiddleware,
  listAllReviews,
);
routes.put(
  "/admin/reviews/:id",
  authMiddleware,
  adminMiddleware,
  moderateReview,
);

// Orders — a signed-in customer sees their own history. Guest tracking uses
// the order number plus the checkout email as the credential, so it is rate
// limited.
routes.get("/orders", authMiddleware, listMyOrders);
routes.get(
  "/orders/track",
  rateLimit({ key: "order-track", windowMs: 60_000, max: 30 }),
  trackOrder,
);
routes.get("/orders/:id", authMiddleware, getMyOrder);

// Admin order management.
routes.get("/admin/orders", authMiddleware, adminMiddleware, listAdminOrders);
routes.get(
  "/admin/orders/:id",
  authMiddleware,
  adminMiddleware,
  getAdminOrder,
);
routes.put(
  "/admin/orders/:id/status",
  authMiddleware,
  adminMiddleware,
  updateOrderStatus,
);
routes.put(
  "/admin/orders/:id/shipment",
  authMiddleware,
  adminMiddleware,
  updateOrderShipment,
);

// Payments — purchasing requires a signed-in account. Browsing stays public,
// but no order or payment row can be created from a guest request.
routes.post(
  "/payments",
  authMiddleware,
  rateLimit({ key: "payments", windowMs: 60_000, max: 20 }),
  createPayment,
);
routes.get(
  "/admin/payments",
  authMiddleware,
  adminMiddleware,
  listPayments,
);

// Razorpay — Test Mode checkout.
//
// The webhook is called by Razorpay's servers, not the browser: it is not
// authenticated and not rate limited, because a blocked delivery would be
// retried by the provider.
routes.get("/payments/razorpay/config", getRazorpayConfig);
routes.post(
  "/payments/razorpay/order",
  authMiddleware,
  rateLimit({ key: "razorpay-order", windowMs: 60_000, max: 20 }),
  createRazorpayOrder,
);
routes.post(
  "/payments/razorpay/verify",
  authMiddleware,
  rateLimit({ key: "razorpay-verify", windowMs: 60_000, max: 30 }),
  verifyRazorpayPayment,
);
routes.post("/payments/razorpay/webhook", razorpayWebhook);

// AI shopping assistant — guests and signed-in shoppers, rate limited per IP.
// Answers are grounded in the knowledge base only; no product, order or
// customer data is sent to the provider.
routes.get(
  "/chat/health",
  rateLimit({ key: "ai-health", windowMs: 60_000, max: 60 }),
  chatHealth,
);
routes.post(
  "/chat",
  rateLimit({ key: "ai-chat", windowMs: 60_000, max: 20 }),
  optionalAuthMiddleware,
  chat,
);
routes.post(
  "/chat/stream",
  rateLimit({ key: "ai-chat-stream", windowMs: 60_000, max: 10 }),
  optionalAuthMiddleware,
  chatStream,
);

// Knowledge base — admin only. Documents are static Markdown files; live
// products and private orders are never stored here. The search route is
// registered before `/:id` so "search" is not treated as a document id.
routes.get(
  "/admin/knowledge/search",
  authMiddleware,
  adminMiddleware,
  searchKnowledgeDocuments,
);
routes.get(
  "/admin/knowledge",
  authMiddleware,
  adminMiddleware,
  listKnowledgeDocuments,
);
routes.get(
  "/admin/knowledge/:id",
  authMiddleware,
  adminMiddleware,
  getKnowledgeDocument,
);
routes.post(
  "/admin/knowledge",
  authMiddleware,
  adminMiddleware,
  rateLimit({ key: "knowledge-write", windowMs: 60_000, max: 30 }),
  createKnowledgeDocument,
);
routes.put(
  "/admin/knowledge/:id",
  authMiddleware,
  adminMiddleware,
  rateLimit({ key: "knowledge-write", windowMs: 60_000, max: 30 }),
  updateKnowledgeDocument,
);
routes.delete(
  "/admin/knowledge/:id",
  authMiddleware,
  adminMiddleware,
  rateLimit({ key: "knowledge-write", windowMs: 60_000, max: 30 }),
  deleteKnowledgeDocument,
);

export default routes;
