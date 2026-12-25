import { api, authHeader, handleAdminAuthFailure } from "../../lib/api";
import { LoaderCircle, ShoppingBag, Edit3, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { useEffect, useRef, useState } from "react";
import AddProduct from "./AddProduct";
import EditProduct from "./EditProduct";

const AdminProduct = () => {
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

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-4 py-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-bold">Product Management</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="cursor-pointer rounded-lg border border-gray-200 bg-white px-4 py-2 font-semibold transition-colors hover:border-black active:scale-95"
          >
            Add Product
          </button>
          <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2">
            <ShoppingBag size={20} />
            <span className="font-semibold">{data.length} Total Products</span>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white px-4 py-2">
            <select
              aria-label="Filter products by category"
              className="font-semibold focus:outline-none"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
              }}
            >
              <option value="ALL">All</option>
              <option value="MEN">Men</option>
              <option value="WOMEN">Women</option>
              <option value="KIDS">Kids</option>
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 shadow-sm">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="sticky top-0 bg-gray-50">
              <tr className="text-[15px] font-bold uppercase">
                <th className="px-6 py-5">Id</th>
                <th className="px-6 py-5">Product</th>
                <th className="px-6 py-5">Description</th>
                <th className="px-6 py-5 text-right">Pricing</th>
                <th className="px-6 py-5 text-center">Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" className="px-6 py-20 text-center">
                    <div className="flex flex-col items-center justify-center">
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
                        <ShoppingBag className="w-8 h-8" />
                      </div>
                      <h3>No Product Found</h3>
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
                      <div className="flex items-center gap-4">
                        <div className="h-16 w-14 rounded-lg overflow-hidden">
                          <img
                            src={elem.image}
                            alt={elem.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <span className="max-w-38">{elem.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-[15px] line-clamp-2 max-w-xs">
                        {elem.description}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex flex-col">
                        <span className="text-lg font-bold">
                          ₹{elem.discountPrice}
                        </span>
                        <span className="text-[13px] text-gray-500 line-through">
                          ₹{elem.price}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-center items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectProduct(elem);
                            setIsEditOpen(true);
                          }}
                          aria-label={`Edit ${elem.name}`}
                          className="cursor-pointer rounded-xl p-2 hover:text-blue-500"
                          title="Edit Product"
                        >
                          <Edit3 size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteProduct(elem.id)}
                          aria-label={`Delete ${elem.name}`}
                          className="cursor-pointer rounded-xl p-2 hover:text-red-500"
                          title="Delete Product"
                        >
                          <Trash2 size={18} />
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
