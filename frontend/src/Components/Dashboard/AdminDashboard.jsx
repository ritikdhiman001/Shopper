import { Outlet } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import { usePageMeta } from "../../hooks/usePageMeta";

const AdminDashboard = () => {
  usePageMeta({ noindex: true });
  return (
    <div className="flex min-h-screen flex-col bg-mist lg:flex-row">
      <AdminSidebar />
      <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <Outlet />
      </div>
    </div>
  );
};

export default AdminDashboard;
