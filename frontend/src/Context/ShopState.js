import { createContext, useContext } from "react";

export const ShopContext = createContext(null);

export const COUPONS = {
  SHOPPER10: { type: "percent", value: 10, label: "10% off" },
  FLAT200: { type: "flat", value: 200, label: "₹200 off" },
  FREESHIP: { type: "shipping", value: 0, label: "Free shipping" },
};

export const useShop = () => useContext(ShopContext);
