import { X } from "lucide-react";
import { toast } from "react-hot-toast";
import { useEffect, useState } from "react";
import { api, authHeader } from "../../lib/api";
import { fieldClass, Spinner } from "../UI/Primitives";
import ModelUploadField from "./ModelUploadField";
import Select from "../UI/Select";

const EMPTY = {
  name: "",
  price: "",
  discountPrice: "",
  description: "",
  category: "",
};

const labelClass = "text-xs font-semibold uppercase tracking-wide text-muted";

const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

const AddProduct = ({ onClose, refreshProducts }) => {
<<<<<<< HEAD
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    discountPrice: "",
    description: "",
    category: "",
  });
  const [selectedSizes, setSelectedSizes] = useState([]);
=======
  const [formData, setFormData] = useState(EMPTY);
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [model3d, setModel3d] = useState({ file: null, url: "", remove: false });

  useEffect(() => {
    if (!selectedFile) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validate = () => {
    if (!formData.name.trim()) return "Product title is required";
    if (!formData.description.trim()) return "Description is required";
    if (!formData.category) return "Please choose a category";
    if (!selectedFile) return "Please select an image";
    const price = Number(formData.price);
    const discountPrice = Number(formData.discountPrice);
    if (!price || price <= 0) return "Original price must be a positive number";
    if (!discountPrice || discountPrice <= 0)
      return "Discount price must be a positive number";
    if (discountPrice > price)
      return "Discount price cannot be greater than the original price";
    return null;
  };

  const toggleSize = (size) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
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
<<<<<<< HEAD
      form.append("sizes", JSON.stringify(selectedSizes));
      if (!selectedFile) {
        toast.error("Please select an image");
        setIsSubmitting(false);
        return;
      }

      form.append("image", selectedFile);

      await axios.post(import.meta.env.VITE_API_URL + "/clothes", form, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      toast.success("Product Added Successfully");
=======
      form.append("image", selectedFile);

      if (model3d.file) form.append("model3d", model3d.file);
      if (model3d.url) form.append("model3dUrl", model3d.url);

      await api.postForm("/clothes", form, authHeader());
      toast.success("Product added successfully");
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
      refreshProducts();
      onClose();
    } catch (error) {
      toast.error(error.message || "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add product"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
    >
      <div
        className="absolute inset-0 animate-fade bg-overlay backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative max-h-[92vh] w-full max-w-lg animate-pop overflow-y-auto rounded-3xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            New Product
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
          <label htmlFor="add-name" className="flex flex-col gap-1.5">
            <span className={labelClass}>Product Title</span>
            <input
              id="add-name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="Classic Oxford Shirt"
              className={fieldClass}
            />
          </label>

          <label htmlFor="add-image" className="flex flex-col gap-1.5">
            <span className={labelClass}>Product Image</span>
            <input
              id="add-image"
              type="file"
              name="image"
              accept="image/*"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-mist file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
            />
            {preview ? (
              <img
                src={preview}
                alt="Preview"
                className="mt-1 h-32 w-24 rounded-xl object-cover"
              />
            ) : null}
          </label>

          <ModelUploadField
            id="add-model3d"
            value={model3d}
            onChange={setModel3d}
          />

          <div className="grid grid-cols-2 gap-4">
            <label htmlFor="add-price" className="flex flex-col gap-1.5">
              <span className={labelClass}>Original Price</span>
              <input
                id="add-price"
                type="number"
                min="1"
                name="price"
                value={formData.price}
                onChange={handleChange}
                className={fieldClass}
              />
            </label>
            <label htmlFor="add-discount-price" className="flex flex-col gap-1.5">
              <span className={labelClass}>Discount Price</span>
              <input
                id="add-discount-price"
                type="number"
                min="1"
                name="discountPrice"
                value={formData.discountPrice}
                onChange={handleChange}
                className={fieldClass}
              />
            </label>
          </div>

          <label htmlFor="add-category" className="flex flex-col gap-1.5">
            <span className={labelClass}>Category</span>
            <Select
              id="add-category"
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

<<<<<<< HEAD
          <div className="py-1">
            <label className="text-[16px] font-medium">Available Sizes</label>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => toggleSize(size)}
                  className={`px-3.5 py-1.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${selectedSizes.includes(size)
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
            </label>
=======
          <label htmlFor="add-description" className="flex flex-col gap-1.5">
            <span className={labelClass}>Product Description</span>
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
            <textarea
              id="add-description"
              name="description"
              rows="3"
              value={formData.description}
              onChange={handleChange}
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
              disabled={isSubmitting}
              type="submit"
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-on-ink transition-all hover:bg-ink-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? <Spinner className="h-4 w-4" /> : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddProduct;
