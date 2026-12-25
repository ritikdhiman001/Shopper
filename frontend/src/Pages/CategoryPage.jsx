import { Link, useParams } from "react-router-dom";
import { ProductGrid } from "../Components/ProductGrid/ProductGrid";
import { Button, Container } from "../Components/UI/Primitives";
import { useShop } from "../Context/ShopState";
import { CATEGORY_ROUTES } from "../lib/format";
import { usePageMeta } from "../hooks/usePageMeta";

const CATEGORIES = {
  mens: { label: "Men", value: CATEGORY_ROUTES.mens },
  womens: { label: "Women", value: CATEGORY_ROUTES.womens },
  kids: { label: "Kids", value: CATEGORY_ROUTES.kids },
};

const CategoryPage = () => {
  const { type } = useParams();
  const { products, productsLoading, productsError } = useShop();

  const config = CATEGORIES[type];

  usePageMeta({
    title: config ? `${config.label}'s collection` : "Collection not found",
    description: config
      ? `Shop the ${config.label} collection at Shopper — new drops, everyday essentials and easy 7-day returns.`
      : "This collection could not be found. Browse the full Shopper catalogue instead.",
  });

  // Unknown collection slug — show a helpful empty state instead of every product.
  if (!config) {
    return (
      <Container className="flex min-h-[50vh] flex-col items-center justify-center py-20 text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Collection not found
        </h1>
        <p className="mt-3 max-w-md text-sm text-muted">
          We couldn&apos;t find a collection called “{type}”. Browse the full
          catalogue instead.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/shop">
            <Button size="lg">Browse all products</Button>
          </Link>
          <Link to="/category/mens">
            <Button size="lg" variant="outline">
              Shop men
            </Button>
          </Link>
        </div>
      </Container>
    );
  }

  const items = products.filter(
    (p) => String(p.category || "").toUpperCase() === config.value,
  );

  return (
    <div>
      <div className="border-b border-line bg-mist">
        <Container className="py-10 sm:py-14">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Collection
          </span>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
            {config.label}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {items.length} piece{items.length === 1 ? "" : "s"} in this
            collection
          </p>
        </Container>
      </div>

      <ProductGrid
        items={items}
        loading={productsLoading}
        error={productsError}
        title={`${config.label} collection`}
        showFilters
        lockedCategory={config.value}
        initialCategory={config.value}
      />
    </div>
  );
};

export default CategoryPage;
