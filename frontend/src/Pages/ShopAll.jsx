import { ProductGrid } from "../Components/ProductGrid/ProductGrid";
import { Container } from "../Components/UI/Primitives";
import { useShop } from "../Context/ShopState";
import { usePageMeta } from "../hooks/usePageMeta";

const ShopAll = () => {
  usePageMeta({
    title: "Shop all products",
    description:
      "Browse every piece in the Shopper catalogue across men, women and kids, with filters and live pricing.",
  });
  const { products, productsLoading, productsError } = useShop();

  return (
    <div>
      <div className="border-b border-line bg-mist">
        <Container className="py-10 sm:py-14">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Catalogue
          </span>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
            All products
          </h1>
          <p className="mt-2 text-sm text-muted">
            {products.length} pieces across men, women and kids
          </p>
        </Container>
      </div>

      <ProductGrid
        items={products}
        loading={productsLoading}
        error={productsError}
        title="Shop everything"
        showFilters
      />
    </div>
  );
};

export default ShopAll;
