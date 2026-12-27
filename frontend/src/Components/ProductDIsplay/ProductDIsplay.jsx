import { useContext, useState } from "react";
import { ShopContext } from "../../Context/ShopContext";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";

const ProductDisplay = ({ product }) => {
  const { addToCart, cartItems } = useContext(ShopContext);
  const navigate = useNavigate();
  console.log(import.meta.env.VITE_API_URL);

  if (!product) return null;

  const { id, image, name, discountPrice, price, description, sizes } = product;
  const discount = Math.round(((price - discountPrice) / price) * 100);

  const availableSizes = Array.isArray(sizes)
    ? sizes
    : typeof sizes === "string"
      ? (() => {
        try {
          const parsed = JSON.parse(sizes);
          return Array.isArray(parsed) ? parsed : [sizes];
        } catch {
          return sizes.split(",").map((s) => s.trim()).filter(Boolean);
        }
      })()
      : [];

  const [selectedSize, setSelectedSize] = useState(
    availableSizes.length > 0 ? availableSizes[0] : null
  );

  const handleCartClick = () => {
    if (!cartItems[id]) {
      addToCart(id);
      toast.success("Item Added Successfull");
    } else {
      navigate("/cart");
    }
  };
  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 min-h-auto">
        <div className="flex items-center justify-center p-6 md:p-10 bg-[#f8f8f8] lg:bg-transparent">
          <img
            src={image}
            alt={name}
            className="w-full max-w-sm md:max-w-md lg:max-h-140 object-contain drop-shadow-2xl"
          />
        </div>
        <div className="p-6 md:p-10 lg:p-20 flex flex-col justify-center">
          {discount > 0 && (
            <span className="text-orange-600 font-bold text-sm mb-2 uppercase tracking-widest">
              Save {discount}%
            </span>
          )}

          <h1 className="text-3xl md:text-5xl font-extrabold leading-tight text-gray-900">
            {name}
          </h1>

          <div className="flex items-center gap-4 mt-4 md:mt-6">
            <span className="text-2xl md:text-4xl font-bold text-black">
              ₹{Number(discountPrice).toLocaleString()}
            </span>

            <span className="text-gray-400 line-through text-base md:text-xl">
              ₹{Number(price).toLocaleString()}
            </span>
          </div>
          <div className="py-4 text-gray-600 mt-4 md:mt-6 text-sm md:text-lg leading-relaxed ">
            <p>{description}</p>
          </div>

          {availableSizes.length > 0 && (
            <div className="mt-2 mb-2">
              <h2 className="text-base font-semibold text-gray-900 mb-3">
                Select Size
              </h2>
              <div className="flex flex-wrap gap-3">
                {availableSizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`min-w-[48px] h-12 px-4 rounded-xl font-bold text-sm border flex items-center justify-center transition-all cursor-pointer ${selectedSize === size
                      ? "bg-black text-white border-black shadow-sm"
                      : "bg-white text-gray-800 border-gray-300 hover:border-gray-500"
                      }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={handleCartClick}
            className="mt-8 bg-black hover:bg-black text-white py-4 px-8 rounded-xl font-semibold tracking-wider uppercase cursor-pointer active:scale-95 transition-transform w-full lg:w-max"
          >
            {cartItems[id] ? "Go To Cart" : "Add To Cart"}
          </button>
        </div>
      </div>
    </>
  );
};

export default ProductDisplay;
