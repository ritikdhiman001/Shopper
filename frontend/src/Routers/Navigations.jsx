import { Outlet, Route, Routes } from "react-router-dom";
import Navbar from "../Components/Navbar/Navbar";
import Home from "../Pages/Shop";
import ShopAll from "../Pages/ShopAll";
import { Product } from "../Pages/Product";
import { Cart } from "../Pages/Cart";
import { Checkout } from "../Pages/Checkout";
import Orders from "../Pages/Orders";
import Wishlist from "../Pages/Wishlist";
import Footer from "../Components/Footer/Footer";
import Signup from "../Pages/Signup";
import Login from "../Pages/Login";
import CategoryPage from "../Pages/CategoryPage";
import NotFound from "../Pages/NotFound";
import ScrollToTop from "./ScrollToTop";
import AdminDashboard from "../Components/Dashboard/AdminDashboard";
import AdminLogin from "../Components/Dashboard/AdminLogin";
import AdminRoute from "./AdminRoute";
import Users from "../Components/Dashboard/Users";
import AdminProduct from "../Components/Dashboard/AdminProduct";
import AdminOverview from "../Components/Dashboard/AdminOverview";
import Sales from "../Components/Dashboard/Sales";

const UserLayout = () => {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1 pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-0">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

function Navigations() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Storefront */}
        <Route element={<UserLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<ShopAll />} />
          <Route path="/category/:type" element={<CategoryPage />} />
          <Route path="/product/:productId" element={<Product />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/wishlist" element={<Wishlist />} />
          {/* Catch-all inside the storefront layout so it keeps the nav */}
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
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
          <Route path="users" element={<Users />} />
          <Route path="products" element={<AdminProduct />} />
          <Route path="sales" element={<Sales />} />
        </Route>
      </Routes>
    </>
  );
}

export default Navigations;
