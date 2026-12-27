import { useEffect, useState } from "react";
import { api, authHeader, handleAdminAuthFailure } from "../../lib/api";
import { UserPen, Trash2, UsersIcon } from "lucide-react";
import { toast } from "react-hot-toast";
import EditUser from "./EditUser";
import { usePageMeta } from "../../hooks/usePageMeta";
import DataTable, { TableActionButton } from "../UI/DataTable";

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
        tableLabel="Users"
        rows={data}
        loading={isLoading}
        error={error}
        onRetry={fetchData}
        empty={{
          icon: UsersIcon,
          title: "No users found",
        }}
        columns={[
          {
            key: "index",
            header: "#",
            className: "hidden w-14 xl:table-cell",
            cellClassName: "text-muted",
            render: (_elem, idx) => idx + 1,
          },
          {
            key: "user",
            header: "User",
            render: (elem) => (
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand/10 font-display text-sm font-bold uppercase text-brand-text">
                  {(elem.name || elem.email || "U").slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <span className="block truncate font-medium text-ink">
                    {elem.name}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {elem.email}
                  </span>
                </div>
              </div>
            ),
          },
          {
            key: "address",
            header: "Address",
            className: "hidden xl:table-cell",
            render: (elem) => (
              <p className="max-w-60 truncate text-muted">{elem.address || "—"}</p>
            ),
          },
          {
            key: "contact",
            header: "Contact",
            className: "hidden lg:table-cell",
            render: (elem) => (
              <span className="whitespace-nowrap text-muted">
                {elem.phone || "—"}
              </span>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            align: "right",
            className: "w-28",
            render: (elem) => (
              <div className="flex items-center justify-end gap-1.5">
                <TableActionButton
                  label={`Edit ${elem.name}`}
                  title="Edit user"
                  onClick={() => {
                    setSelectedUser(elem);
                    setIsEditOpen(true);
                  }}
                >
                  <UserPen size={16} />
                </TableActionButton>
                <TableActionButton
                  label={`Delete ${elem.name}`}
                  title="Delete user"
                  tone="danger"
                  onClick={() => deleteUser(elem.id)}
                >
                  <Trash2 size={16} />
                </TableActionButton>
              </div>
            ),
          },
        ]}
        renderMobileItem={(elem) => (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand/10 font-display text-sm font-bold uppercase text-brand-text">
                {(elem.name || elem.email || "U").slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{elem.name}</p>
                <p className="truncate text-xs text-muted">{elem.email}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <TableActionButton
                  label={`Edit ${elem.name}`}
                  title="Edit user"
                  onClick={() => {
                    setSelectedUser(elem);
                    setIsEditOpen(true);
                  }}
                >
                  <UserPen size={16} />
                </TableActionButton>
                <TableActionButton
                  label={`Delete ${elem.name}`}
                  title="Delete user"
                  tone="danger"
                  onClick={() => deleteUser(elem.id)}
                >
                  <Trash2 size={16} />
                </TableActionButton>
              </div>
            </div>
            <dl className="grid grid-cols-1 gap-1 text-xs">
              <div className="flex gap-2">
                <dt className="shrink-0 text-faint">Phone</dt>
                <dd className="min-w-0 truncate text-muted">
                  {elem.phone || "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="shrink-0 text-faint">Address</dt>
                <dd className="min-w-0 text-muted">{elem.address || "—"}</dd>
              </div>
            </dl>
          </div>
        )}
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
