import { useEffect, useState } from "react";
import { api, authHeader, handleAdminAuthFailure } from "../../lib/api";
import { UserPen, Trash2, UsersIcon } from "lucide-react";
import { toast } from "react-hot-toast";
import EditUser from "./EditUser";
import { usePageMeta } from "../../hooks/usePageMeta";
import { DataTable } from "../UI/DataTable";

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

  const columns = [
    {
      key: "index",
      header: "#",
      headClassName: "w-14",
      mobile: "hide",
      cell: (_, index) => <span className="text-muted">{index + 1}</span>,
    },
    {
      key: "user",
      header: "User",
      mobile: "title",
      cell: (elem) => (
        <div className="flex min-w-0 flex-col">
          <span className="font-medium text-ink">{elem.name || "Unnamed"}</span>
          <span className="break-words text-xs text-muted">
            {elem.email || "—"}
          </span>
        </div>
      ),
    },
    {
      key: "address",
      header: "Address",
      cell: (elem) => (
        <p className="max-w-xs break-words text-muted">{elem.address || "—"}</p>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (elem) => (
        <span className="text-muted">{elem.phone || "—"}</span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      mobile: "footer",
      cell: (elem) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={() => {
              setSelectedUser(elem);
              setIsEditOpen(true);
            }}
            aria-label={`Edit ${elem.name || "user"}`}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-ink"
            title="Edit User"
          >
            <UserPen size={17} />
          </button>
          <button
            type="button"
            onClick={() => deleteUser(elem.id)}
            aria-label={`Delete ${elem.name || "user"}`}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-red-500/10 hover:text-red-600"
            title="Delete User"
          >
            <Trash2 size={17} />
          </button>
        </div>
      ),
    },
  ];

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

      <DataTable
        columns={columns}
        rows={data}
        loading={isLoading && data.length === 0}
        error={error}
        onRetry={fetchData}
        ariaLabel="Customers"
        label="customers"
        empty={{
          icon: <UsersIcon className="h-7 w-7" />,
          title: "No users found",
        }}
      />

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
