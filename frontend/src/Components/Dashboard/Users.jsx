import { useEffect, useState } from "react";
import { api, authHeader, handleAdminAuthFailure } from "../../lib/api";
import { LoaderCircle, UserPen, Trash2, UsersIcon } from "lucide-react";
import { toast } from "react-hot-toast";
import EditUser from "./EditUser";
import { usePageMeta } from "../../hooks/usePageMeta";

const Users = () => {
  usePageMeta({ title: "Admin customers", noindex: true });
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);

  const deleteUser = async (id) => {
    const confirmDelete = window.confirm(`Are You Sure To Delete User ? `);

    if (!confirmDelete) return;
    try {
<<<<<<< HEAD
      const token = localStorage.getItem("token");
      await axios.delete(
        import.meta.env.VITE_API_URL + `/admin/user/${id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );
      toast.success("User Delete Successfully");
=======
      await api.delete(`/admin/user/${id}`, authHeader());
      toast.success("User deleted successfully");
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261

      setData((prev) => prev.filter((user) => user.id !== id));
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Failed to delete user");
    }
  };

  const fetchData = async () => {
    try {
      setIsLoading(true);
<<<<<<< HEAD
      const token = localStorage.getItem("token");
      const res = await axios.get(
        import.meta.env.VITE_API_URL + "/api/admin/users",
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      setData(res.data.data);
    } catch (error) {
      toast.error("Failed to fetch user data");
      console.error(error);
=======
      setError("");
      const res = await api.get("/admin/users", authHeader());
      setData(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      setError(err.message || "Failed to fetch user data");
      toast.error(err.message || "Failed to fetch user data");
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Customers
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            User Management
          </h1>
        </div>
        <div className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink">
          <UsersIcon size={17} className="text-muted" />
          {data.length} Users
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="sticky top-0 z-10 bg-mist">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-muted">
                <th className="px-5 py-4">#</th>
                <th className="px-5 py-4">User</th>
                <th className="px-5 py-4">Address</th>
                <th className="px-5 py-4">Contact</th>
                <th className="px-5 py-4 text-center">Actions</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="5" className="px-6 py-20 text-center">
                    <LoaderCircle className="mx-auto h-9 w-9 animate-spin text-muted" />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="5" className="px-6 py-20 text-center">
                    <p className="font-semibold text-red-600">{error}</p>
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-20 text-center">
                    <div className="flex flex-col items-center">
                      <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-mist text-muted">
                        <UsersIcon className="h-7 w-7" />
                      </div>
                      <p className="font-display font-semibold text-ink">
                        No users found
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                data.map((elem, idx) => (
                  <tr
                    key={elem.id || idx}
                    className="border-b border-line text-sm transition-colors last:border-0 hover:bg-mist/60"
                  >
                    <td className="px-5 py-4 text-muted">{idx + 1}</td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col">
                        <span className="font-medium text-ink">{elem.name}</span>
                        <span className="text-xs text-muted">{elem.email}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-muted">{elem.address}</td>
                    <td className="px-5 py-4 text-muted">{elem.phone}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(elem);
                            setIsEditOpen(true);
                          }}
                          aria-label={`Edit ${elem.name}`}
                          className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-ink"
                          title="Edit User"
                        >
                          <UserPen size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteUser(elem.id)}
                          aria-label={`Delete ${elem.name}`}
                          className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-red-500/10 hover:text-red-600"
                          title="Delete User"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {isEditOpen && (
        <EditUser
          user={selectedUser}
          onClose={() => setIsEditOpen(false)}
          refreshUser={fetchData}
        />
      )}
    </div>
  );
};

export default Users;
