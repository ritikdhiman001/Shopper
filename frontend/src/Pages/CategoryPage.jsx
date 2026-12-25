import { useParams } from "react-router-dom";
import { ProductGrid } from "../Components/ProductGrid/ProductGrid";
import { Container } from "../Components/UI/Primitives";
import { useShop } from "../Context/ShopState";
import { CATEGORY_ROUTES } from "../lib/format";

const CATEGORIES = {
  mens: { label: "Men", value: CATEGORY_ROUTES.mens },
  womens: { label: "Women", value: CATEGORY_ROUTES.womens },
  kids: { label: "Kids", value: CATEGORY_ROUTES.kids },
};

const CategoryPage = () => {
  const { type } = useParams();
  const { products, productsLoading, productsError } = useShop();

  const config = CATEGORIES[type];
  const label = config?.label || "Category";
  const items = config
    ? products.filter(
        (p) => String(p.category || "").toUpperCase() === config.value,
      )
    : products;

  return (
    <div>
      <div className="border-b border-line bg-mist">
        <Container className="py-10 sm:py-14">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand">
            Collection
          </span>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
            {label}
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            {items.length} piece{items.length === 1 ? "" : "s"} in this
            collection
          </p>
        </Container>
      </div>

      <ProductGrid
        items={items}
        loading={productsLoading}
        error={productsError}
        title={`${label} collection`}
        showFilters
        scoped
        lockedCategory={config?.value}
        initialCategory={config?.value}
      />
    </div>
  );
};

export default CategoryPage;
