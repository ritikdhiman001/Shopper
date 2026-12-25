import { X } from "lucide-react";
import { toast } from "react-hot-toast";
import { useEffect, useState } from "react";
import { api, authHeader } from "../../lib/api";

const EMPTY = {
  name: "",
  price: "",
  discountPrice: "",
  description: "",
  category: "",
};

const AddProduct = ({ onClose, refreshProducts }) => {
  const [formData, setFormData] = useState(EMPTY);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState("");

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
      form.append("image", selectedFile);

      await api.postForm("/clothes", form, authHeader());
      toast.success("Product added successfully");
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-6 py-4">
          <h2 className="text-xl font-bold">New Product</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded-full p-1 text-black hover:bg-gray-200"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          <div className="py-1">
            <label
              htmlFor="add-name"
              className="text-[16px] font-medium"
            >
              Product Title
            </label>
            <input
              id="add-name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="Classic Oxford Shirt"
              className="w-full rounded-xl border border-gray-300 px-4 py-2 outline-none focus:border-black"
            />
          </div>

          <div className="py-1">
            <label htmlFor="add-image" className="text-[16px] font-medium">
              Product Image
            </label>
            <input
              id="add-image"
              type="file"
              name="image"
              accept="image/*"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="w-full rounded-xl border border-gray-300 px-2 py-2 outline-none"
            />
            {preview ? (
              <img
                src={preview}
                alt="Preview"
                className="mt-3 h-32 w-24 rounded-xl object-cover"
              />
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="py-1">
              <label
                htmlFor="add-price"
                className="text-[16px] font-medium"
              >
                Original Price
              </label>
              <input
                id="add-price"
                type="number"
                min="1"
                name="price"
                value={formData.price}
                onChange={handleChange}
                className="w-full rounded-xl border border-gray-300 px-4 py-2 outline-none"
              />
            </div>
            <div className="py-1">
              <label
                htmlFor="add-discount-price"
                className="text-[16px] font-medium"
              >
                Discount Price
              </label>
              <input
                id="add-discount-price"
                type="number"
                min="1"
                name="discountPrice"
                value={formData.discountPrice}
                onChange={handleChange}
                className="w-full rounded-xl border border-gray-300 px-4 py-2 outline-none"
              />
            </div>
          </div>

          <div className="py-1">
            <label
              htmlFor="add-category"
              className="text-[16px] font-medium"
            >
              Category
            </label>
            <select
              id="add-category"
              name="category"
              value={formData.category}
              onChange={handleChange}
              className="w-full rounded-xl border border-gray-300 px-4 py-2 outline-none"
            >
              <option value="">Select Category</option>
              <option value="MEN">Men</option>
              <option value="WOMEN">Women</option>
              <option value="KIDS">Kids</option>
            </select>
          </div>

          <div className="py-1">
            <label
              htmlFor="add-description"
              className="block text-[16px] font-medium"
            >
              Product Description
            </label>
            <textarea
              id="add-description"
              name="description"
              rows="3"
              value={formData.description}
              onChange={handleChange}
              className="w-full resize-none rounded-xl border border-gray-300 px-4 py-2 outline-none"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 cursor-pointer rounded-xl border border-gray-200 py-3 font-medium"
            >
              Cancel
            </button>
            <button
              disabled={isSubmitting}
              type="submit"
              className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-black py-3 font-medium text-white active:scale-95 disabled:opacity-60"
            >
              {isSubmitting ? (
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <p>Save</p>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddProduct;
