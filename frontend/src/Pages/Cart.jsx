import { CartItems } from "../Components/CartItems/CartItems";
import { usePageMeta } from "../hooks/usePageMeta";

export const Cart = () => {
  usePageMeta({
    title: "Your bag",
    description:
      "Review the pieces in your Shopper bag, apply a coupon and continue to secure checkout.",
  });
  return (
    <div>
      <CartItems />
    </div>
  );
};
