import { Link } from "react-router-dom";
import { Heart, ShoppingBag } from "lucide-react";
import { toast } from "react-hot-toast";
import { useShop } from "../Context/ShopState";
import { Button, Container, EmptyState } from "../Components/UI/Primitives";
import ProductCard from "../Components/ProductCard/ProductCard";
import { usePageMeta } from "../hooks/usePageMeta";

const Wishlist = () => {
  usePageMeta({
    title: "Wishlist",
    description:
      "Your saved Shopper pieces, ready to move to your bag whenever you are.",
  });
  const { wishlist, products, addManyToCart } = useShop();
  const items = products.filter((p) => wishlist.includes(p.id));

  const moveAllToBag = () => {
    if (!items.length) return;
    addManyToCart(items.map((item) => item.id));
    toast.success(`${items.length} item${items.length === 1 ? "" : "s"} added to your bag`);
  };

  if (!items.length) {
    return (
      <Container className="py-16">
        <h1 className="sr-only">My wishlist</h1>
        <EmptyState
          icon={<Heart size={34} className="text-faint" />}
          title="Your wishlist is empty"
          headingLevel={2}
          description="Tap the heart on any product to save it here for later."
          action={
            <Link to="/shop" className="mt-3">
              <Button>Browse products</Button>
            </Link>
          }
        />
      </Container>
    );
  }

  return (
    <Container className="py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Wishlist
          </h1>
          <p className="mt-2 text-sm text-muted">
            {items.length} saved item{items.length === 1 ? "" : "s"}
          </p>
        </div>
        <Button variant="outline" onClick={moveAllToBag}>
          <ShoppingBag size={16} /> Move all to bag
        </Button>
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {items.map((item, i) => (
          <ProductCard key={item.id} product={item} index={i} />
        ))}
      </div>
    </Container>
  );
};

export default Wishlist;
