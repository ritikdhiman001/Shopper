import { lazy, Suspense } from "react";
import { Outlet, Route, Routes } from "react-router-dom";
import Navbar from "../Components/Navbar/Navbar";
import { Spinner } from "../Components/UI/Primitives";
import Home from "../Pages/Shop";
import ShopAll from "../Pages/ShopAll";
import Search from "../Pages/Search";
import { Product } from "../Pages/Product";
import { Cart } from "../Pages/Cart";
import { Checkout } from "../Pages/Checkout";
import Orders from "../Pages/Orders";
import Wishlist from "../Pages/Wishlist";
import Compare from "../Pages/Compare";
import CompareTray from "../Components/Compare/CompareTray";
import Footer from "../Components/Footer/Footer";
import Signup from "../Pages/Signup";
import Login from "../Pages/Login";
import ForgotPassword from "../Pages/ForgotPassword";
import ResetPassword from "../Pages/ResetPassword";
import EmailPreferences from "../Pages/EmailPreferences";
import CategoryPage from "../Pages/CategoryPage";
import NotFound from "../Pages/NotFound";
import ScrollToTop from "./ScrollToTop";
import AdminRoute from "./AdminRoute";
import ProtectedRoute from "./ProtectedRoute";

// The admin studio is split out of the storefront bundle so shoppers never
// download the management screens.
const AdminDashboard = lazy(
  () => import("../Components/Dashboard/AdminDashboard"),
);
const AdminLogin = lazy(() => import("../Components/Dashboard/AdminLogin"));
const Users = lazy(() => import("../Components/Dashboard/Users"));
const AdminProduct = lazy(() => import("../Components/Dashboard/AdminProduct"));
const AdminOverview = lazy(() => import("../Components/Dashboard/AdminOverview"));
const Sales = lazy(() => import("../Components/Dashboard/Sales"));
const AdminOrders = lazy(() => import("../Components/Dashboard/AdminOrders"));
const Reviews = lazy(() => import("../Components/Dashboard/Reviews"));
const Notifications = lazy(
  () => import("../Components/Dashboard/Notifications"),
);
const AdminEmails = lazy(() => import("../Components/Dashboard/AdminEmails"));

const RouteFallback = () => (
  <div className="flex min-h-[60vh] items-center justify-center text-muted">
    <Spinner className="h-8 w-8" />
    <span className="sr-only">Loading</span>
  </div>
);

const UserLayout = () => {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only z-[100] rounded-full bg-ink px-4 py-2 text-sm font-semibold text-on-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Navbar />
      <main
        id="main-content"
        className="flex-1 pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-0"
      >
        <Outlet />
      </main>
      <CompareTray />
      <Footer />
    </div>
  );
};

function Navigations() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Storefront */}
          <Route element={<UserLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/shop" element={<ShopAll />} />
            <Route path="/search" element={<Search />} />
            <Route path="/category/:type" element={<CategoryPage />} />
            <Route path="/product/:productId" element={<Product />} />
            <Route path="/cart" element={<Cart />} />
            <Route
              path="/checkout"
              element={
                <ProtectedRoute>
                  <Checkout />
                </ProtectedRoute>
              }
            />
            <Route path="/orders" element={<Orders />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/compare" element={<Compare />} />
            {/* Catch-all inside the storefront layout so it keeps the nav */}
            <Route path="*" element={<NotFound />} />
          </Route>

          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/email-preferences" element={<EmailPreferences />} />
          <Route path="/unsubscribe" element={<EmailPreferences />} />
          <Route path="/adminlogin" element={<AdminLogin />} />

          {/* Admin */}
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminDashboard />
              </AdminRoute>
            }
          >
            <Route index element={<AdminOverview />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="users" element={<Users />} />
            <Route path="products" element={<AdminProduct />} />
            <Route path="sales" element={<Sales />} />
            <Route path="emails" element={<AdminEmails />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="notifications" element={<Notifications />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}

export default Navigations;
