import { Outlet } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import { usePageMeta } from "../../hooks/usePageMeta";

const AdminDashboard = () => {
  usePageMeta({ noindex: true });
  return (
    <div className="flex h-dvh flex-col bg-mist lg:flex-row">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden p-2 sm:p-4 lg:p-6">
        <div className="flex flex-1 flex-col h-full overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
