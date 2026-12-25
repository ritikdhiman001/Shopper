import { X } from "lucide-react";
import { toast } from "react-hot-toast";
import { useEffect, useState } from "react";
import { api, authHeader } from "../../lib/api";

const EditProduct = ({ product, onClose, refreshProducts }) => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [preview, setPreview] = useState(null);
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

      if (selectedFile) {
        form.append("image", selectedFile);
      }
      await api.putForm(`/clothes/${product.id}`, form, authHeader());
      toast.success("Product updated successfully");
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white">
        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <h2 className="text-xl font-semibold">Edit Product</h2>
          <button
            type="button"
            aria-label="Close edit product dialog"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-gray-200 text-black cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          <div className="py-1">
            <label htmlFor="edit-name" className="text-[16px] font-medium">Product Title</label>
            <input
              required
              type="text"
              id="edit-name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              className="w-full border border-gray-300 px-4 py-2 rounded-xl outline-none"
            />
          </div>

          <div className="py-1">
            <label htmlFor="edit-image" className="text-[16px] font-medium">Product Image</label>
            <div className="flex gap-4">
              {preview && (
                <img
                  src={preview}
                  alt="img"
                  className="mt-3 h-32 w-24 rounded-xl object-cover"
                />
              )}
              <input
                type="file"
                id="edit-image"
              name="image"
                onChange={handleImageChange}
                className="w-full border border-gray-300 pl-1 pr-4 py-2 rounded-xl outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="py-1">
              <label htmlFor="edit-price" className="text-[16px] font-medium">Original Price</label>
              <input
                required
                type="number"
                id="edit-price"
              name="price"
                value={formData.price}
                onChange={handleChange}
                className="w-full border border-gray-300 px-4 py-2 rounded-xl outline-none"
              />
            </div>
            <div className="py-1">
              <label htmlFor="edit-discountPrice" className="text-[16px] font-medium">Discount Price</label>
              <input
                required
                type="number"
                id="edit-discountPrice"
              name="discountPrice"
                value={formData.discountPrice}
                onChange={handleChange}
                className="w-full border border-gray-300 px-4 py-2 rounded-xl outline-none"
              />
            </div>
          </div>

          <div className="py-1">
            <label htmlFor="edit-category" className="text-[16px] font-medium]">Category</label>
            <select
              id="edit-category"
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
            <label htmlFor="edit-description" className="block text-[16px] font-medium">
              Product Description
            </label>
            <textarea
              value={formData.description}
              onChange={handleChange}
              id="edit-description"
              name="description"
              required
              rows="3"
              className="w-full border border-gray-300 px-4 py-2 rounded-xl outline-none resize-none"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 border border-gray-200 font-medium rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 bg-black text-white py-3 rounded-xl font-medium active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <p>Save Changes</p>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditProduct;
