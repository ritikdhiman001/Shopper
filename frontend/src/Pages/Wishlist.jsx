import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { useShop } from "../Context/ShopState";
import { Button, Container, EmptyState } from "../Components/UI/Primitives";
import ProductCard from "../Components/ProductCard/ProductCard";

const Wishlist = () => {
  const { wishlist, products } = useShop();
  const items = products.filter((p) => wishlist.includes(p.id));

  if (!items.length) {
    return (
      <Container className="py-16">
        <EmptyState
          icon={<Heart size={34} className="text-neutral-300" />}
          title="Your wishlist is empty"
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
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Wishlist
      </h1>
      <p className="mt-2 text-sm text-neutral-500">
        {items.length} saved item{items.length === 1 ? "" : "s"}
      </p>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {items.map((item, i) => (
          <ProductCard key={item.id} product={item} index={i} />
        ))}
      </div>
    </Container>
  );
};

export default Wishlist;
