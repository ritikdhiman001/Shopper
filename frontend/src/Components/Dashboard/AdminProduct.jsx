import { api, authHeader, handleAdminAuthFailure } from "../../lib/api";
import { Box, ShoppingBag, Edit3, Trash2, Plus } from "lucide-react";
import { toast } from "react-hot-toast";
import { useEffect, useRef, useState } from "react";
import AddProduct from "./AddProduct";
import EditProduct from "./EditProduct";
import { currency } from "../../lib/format";
import { optimizeImage } from "../../lib/image";
import { usePageMeta } from "../../hooks/usePageMeta";
import Select from "../UI/Select";
import { DataTable } from "../UI/DataTable";

const AdminProduct = () => {
  usePageMeta({ title: "Admin products", noindex: true });
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [category, setCategory] = useState("ALL");

  const [selectProduct, setSelectProduct] = useState(null);
  const latestRequest = useRef(0);

  const deleteProduct = async (id) => {
    const confirmDelete = window.confirm("Are You Sure To Delete Product ?");

    if (!confirmDelete) return;

    try {
      await api.delete(`/clothes/${id}`, authHeader());
      toast.success("Product deleted successfully");
      setData((prev) => prev.filter((product) => product.id !== id));
    } catch (err) {
      if (handleAdminAuthFailure(err)) return;
      toast.error(err.message || "Failed to delete product");
    }
  };

  const fetchData = async (category) => {
    // A request sequence guard stops a slower earlier response from
    // overwriting a newer one when the category filter changes quickly.
    const requestId = ++latestRequest.current;
    try {
      setLoading(true);
      setError("");

      const query = category === "ALL" ? "" : `?category=${category}`;
      const res = await api.get(`/clothes${query}`);
      if (requestId !== latestRequest.current) return;
      setData(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      if (handleAdminAuthFailure(err)) return;
      setError(err.message || "Failed to fetch products");
      toast.error(err.message || "Failed to fetch products");
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  };
  useEffect(() => {
    fetchData(category);
  }, [category]);

  const columns = [
    {
      key: "index",
      header: "#",
      headClassName: "w-14",
      mobile: "hide",
      cell: (_, index) => <span className="text-muted">{index + 1}</span>,
    },
    {
      key: "product",
      header: "Product",
      mobile: "title",
      cell: (elem) => (
        <div className="flex items-center gap-3.5">
          <div className="h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-mist">
            {elem.image ? (
              <img
                src={optimizeImage(elem.image, 120)}
                alt={elem.name}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="grid h-full w-full place-items-center text-faint">
                <Box size={16} />
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="font-medium text-ink">{elem.name}</span>
            {elem.has3dModel ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-solid/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-text">
                <Box size={10} /> 3D
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "description",
      header: "Description",
      cell: (elem) => (
        <p className="line-clamp-2 max-w-xs text-muted">{elem.description}</p>
      ),
    },
    {
      key: "pricing",
      header: "Pricing",
      align: "right",
      cell: (elem) => (
        <div className="flex flex-col">
          <span className="font-bold text-ink">
            {currency(elem.discountPrice)}
          </span>
          <span className="text-xs text-faint line-through">
            {currency(elem.price)}
          </span>
        </div>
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
              setSelectProduct(elem);
              setIsEditOpen(true);
            }}
            aria-label={`Edit ${elem.name}`}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-ink"
            title="Edit Product"
          >
            <Edit3 size={17} />
          </button>
          <button
            type="button"
            onClick={() => deleteProduct(elem.id)}
            aria-label={`Delete ${elem.name}`}
            className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-red-500/10 hover:text-red-600"
            title="Delete Product"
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
            Catalogue
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Product Management
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-semibold text-on-ink transition-all hover:bg-ink-soft active:scale-95"
          >
            <Plus size={16} /> Add Product
          </button>
          <div className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink">
            <ShoppingBag size={17} className="text-muted" />
            {data.length} Products
          </div>
          <div className="flex h-10 items-center rounded-xl border border-line bg-surface px-3">
            <Select
              ariaLabel="Filter products by category"
              options={[
                { value: "ALL", label: "All categories" },
                { value: "MEN", label: "Men" },
                { value: "WOMEN", label: "Women" },
                { value: "KIDS", label: "Kids" },
              ]}
              value={category}
              onChange={(next) => setCategory(next)}
              className="w-fit"
              height="h-9"
              buttonClassName="!border-0 !bg-transparent px-0 font-semibold"
            />
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={data}
        loading={loading && data.length === 0}
        error={error}
        onRetry={() => fetchData(category)}
        ariaLabel="Products"
        label="products"
        maxHeightClass="lg:max-h-[calc(100dvh-9rem)]"
        empty={{
          icon: <ShoppingBag className="h-7 w-7" />,
          title: "No products found",
        }}
      />

      {isAddOpen && (
        <AddProduct
          onClose={() => setIsAddOpen(false)}
          refreshProducts={() => fetchData(category)}
        />
      )}
      {isEditOpen && (
        <EditProduct
          product={selectProduct}
          onClose={() => setIsEditOpen(false)}
          refreshProducts={() => fetchData(category)}
        />
      )}
    </div>
  );
};

export default AdminProduct;
