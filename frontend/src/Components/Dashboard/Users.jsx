import { useEffect, useState } from "react";
import { api, authHeader, handleAdminAuthFailure } from "../../lib/api";
import { LoaderCircle, UserPen, Trash2, UsersIcon } from "lucide-react";
import { toast } from "react-hot-toast";
import EditUser from "./EditUser";

const Users = () => {
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const deleteUser = async (id) => {
    const confirmDelete = window.confirm(`Are You Sure To Delete User ? `);

    if (!confirmDelete) return;
    try {
      await api.delete(`/admin/user/${id}`, authHeader());
      toast.success("User deleted successfully");

      setData((prev) => prev.filter((user) => user.id !== id));
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Failed to delete user");
    }
  };

  const fetchData = async () => {
    try {
      setIsLoading(true);
      setError("");
      const res = await api.get("/admin/users", authHeader());
      setData(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      setError(err.message || "Failed to fetch user data");
      toast.error(err.message || "Failed to fetch user data");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-3 py-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-bold">User Management</h1>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-sm">
          <UsersIcon size={20} />
          <span className="font-semibold">{data.length} Total Users</span>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 shadow-sm">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="sticky top-0 bg-gray-50">
              <tr className="text-[15px] font-bold uppercase">
                <th className="px-6 py-4">Id</th>
                <th className="px-6 py-4">User Details</th>
                <th className="px-6 py-4">Address</th>
                <th className="px-6 py-4">Contact</th>
                <th className="px-6 py-4">Actions</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="5" className="px-6 py-20 text-center">
                    <div className="flex flex-col justify-center items-center ">
                      <LoaderCircle className="w-10 h-10 text-black animate-spin" />
                    </div>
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
                      <div className="bg-gray-100 p-4 rounded-full mb-4">
                        <UsersIcon className="w-8 h-8" />
                      </div>
                      <p>No users found</p>
                    </div>
                  </td>
                </tr>
              ) : (
                data.map((elem, idx) => (
                  <tr
                    key={elem.id || idx}
                    className="hover:bg-gray-50/80 transition-all duration-200 group text-[15px] border-b border-gray-200"
                  >
                    <td className="px-6 py-4">{idx + 1}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span>{elem.name}</span>
                        <span>{elem.email}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">{elem.address}</td>
                    <td className="px-6 py-4">{elem.phone}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-5 ">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(elem);
                            setIsEditOpen(true);
                          }}
                          aria-label={`Edit ${elem.name}`}
                          className="cursor-pointer hover:text-blue-600"
                          title="Edit User"
                        >
                          <UserPen size={20} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteUser(elem.id)}
                          aria-label={`Delete ${elem.name}`}
                          className="cursor-pointer hover:text-red-600"
                          title="Delete User"
                        >
                          <Trash2 size={19} />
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
