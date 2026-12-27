import { X } from "lucide-react";
import { toast } from "react-hot-toast";
import { useEffect, useState } from "react";
import { api, authHeader } from "../../lib/api";
import { fieldClass, Spinner } from "../UI/Primitives";
import Select from "../UI/Select";

const labelClass = "text-xs font-semibold uppercase tracking-wide text-muted";

const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

const EditProduct = ({ product, onClose, refreshProducts }) => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [preview, setPreview] = useState(null);
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    discountPrice: "",
    description: "",
    category: "",
  });

  useEffect(() => {
    if (product) {
      setFormData({
        name: product.name,
        price: product.price,
        discountPrice: product.discountPrice,
        description: product.description,
        category: product.category,
      });
      setSelectedSizes(product.sizes || []);
      setPreview(product.image);
      setSelectedFile(null);
    }
  }, [product]);

  useEffect(() => {
    return () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const toggleSize = (size) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (!file) {
      setPreview(product?.image || null);
      return;
    }
    setPreview(URL.createObjectURL(file));
  };

  const validate = () => {
    if (!formData.name.trim()) return "Product title is required";
    if (!formData.description.trim()) return "Description is required";
    if (!formData.category) return "Please choose a category";
    const price = Number(formData.price);
    const discountPrice = Number(formData.discountPrice);
    if (!price || price <= 0) return "Original price must be a positive number";
    if (!discountPrice || discountPrice <= 0)
      return "Discount price must be a positive number";
    if (discountPrice > price)
      return "Discount price cannot be greater than the original price";
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const invalid = validate();
    if (invalid) {
      toast.error(invalid);
      return;
    }

    setIsSubmitting(true);

    try {
      const form = new FormData();
      form.append("name", formData.name);
      form.append("price", formData.price);
      form.append("discountPrice", formData.discountPrice);
      form.append("description", formData.description);
      form.append("category", formData.category);
      form.append("sizes", JSON.stringify(selectedSizes));

      if (selectedFile) {
        form.append("image", selectedFile);
      }
<<<<<<< HEAD
      await axios.put(import.meta.env.VITE_API_URL + `/clothes/${product.id}`, form, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Product Update Successfully");
=======
      await api.putForm(`/clothes/${product.id}`, form, authHeader());
      toast.success("Product updated successfully");
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
      refreshProducts();
      onClose();
    } catch (error) {
      toast.error(error.message || "Failed to update product");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit product"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 animate-fade bg-overlay backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative max-h-[92vh] w-full max-w-lg animate-pop overflow-y-auto rounded-3xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            Edit Product
          </h2>
          <button
            type="button"
            aria-label="Close edit product dialog"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
          <label htmlFor="edit-name" className="flex flex-col gap-1.5">
            <span className={labelClass}>Product Title</span>
            <input
              required
              type="text"
              id="edit-name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              className={fieldClass}
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-image" className={labelClass}>
              Product Image
            </label>
            <div className="flex items-center gap-4">
              {preview ? (
                <img
                  src={preview}
                  alt="Preview"
                  className="h-24 w-20 shrink-0 rounded-xl object-cover"
                />
              ) : null}
              <input
                type="file"
                id="edit-image"
                name="image"
                onChange={handleImageChange}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-mist file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label htmlFor="edit-price" className="flex flex-col gap-1.5">
              <span className={labelClass}>Original Price</span>
              <input
                required
                type="number"
                id="edit-price"
                name="price"
                value={formData.price}
                onChange={handleChange}
                className={fieldClass}
              />
            </label>
            <label htmlFor="edit-discountPrice" className="flex flex-col gap-1.5">
              <span className={labelClass}>Discount Price</span>
              <input
                required
                type="number"
                id="edit-discountPrice"
                name="discountPrice"
                value={formData.discountPrice}
                onChange={handleChange}
                className={fieldClass}
              />
<<<<<<< HEAD
            </div>
          </div>

          <div className="py-1">
            <label className="text-[16px] font-medium">Category</label>
            <select
              name="category"
              required
              value={formData.category}
              onChange={handleChange}
              className="w-full border border-gray-300 px-4 py-2 rounded-xl outline-none"
            >
              <option value="">Select Category</option>
              <option value="MEN">Men</option>
              <option value="WOMEN">Women</option>
              <option value="KIDS">Kids</option>
            </select>
          </div>

          <div className="py-1">
            <label className="text-[16px] font-medium">Available Sizes</label>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => toggleSize(size)}
                  className={`px-3.5 py-1.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                    selectedSizes.includes(size)
                      ? "bg-black text-white border-black"
                      : "bg-white text-gray-700 border-gray-300 hover:border-gray-400"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <div className="py-1">
            <label className="block text-[16px] font-medium">
              Product Description
=======
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
            </label>
          </div>

          <label htmlFor="edit-category" className="flex flex-col gap-1.5">
            <span className={labelClass}>Category</span>
            <Select
              id="edit-category"
              name="category"
              value={formData.category}
              onChange={(next) =>
                setFormData((prev) => ({ ...prev, category: next }))
              }
              options={[
                { value: "", label: "Select Category" },
                { value: "MEN", label: "Men" },
                { value: "WOMEN", label: "Women" },
                { value: "KIDS", label: "Kids" },
              ]}
              placeholder="Select Category"
              ariaLabel="Category"
            />
          </label>

          <label htmlFor="edit-description" className="flex flex-col gap-1.5">
            <span className={labelClass}>Product Description</span>
            <textarea
              value={formData.description}
              onChange={handleChange}
              id="edit-description"
              name="description"
              required
              rows="3"
              className={`${fieldClass} h-auto min-h-24 resize-none py-2.5`}
            />
          </label>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-xl border border-line text-sm font-semibold text-ink transition-colors hover:bg-mist"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-on-ink transition-all hover:bg-ink-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Spinner className="h-4 w-4" />
              ) : (
                "Save Changes"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditProduct;
