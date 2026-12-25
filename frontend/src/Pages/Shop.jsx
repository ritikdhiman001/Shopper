import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Hero } from "../Components/Hero/Hero";
import { CategoryTiles } from "../Components/CategoryTiles/CategoryTiles";
import { Offers } from "../Components/Offers/Offers";
import { Newsletter } from "../Components/Newsletter/Newsletter";
import { ProductRail } from "../Components/ProductGrid/ProductGrid";
import { Container, SectionHead } from "../Components/UI/Primitives";
import { useShop } from "../Context/ShopState";
import { CATEGORY_ROUTES } from "../lib/format";
import { usePageMeta } from "../hooks/usePageMeta";

const COLLECTION_COLUMNS = "grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4";

function Home() {
  usePageMeta({
    title: "Shopper — Modern Fashion & Everyday Essentials",
    description:
      "Curated everyday wear and trend-led drops for men, women and kids. Free shipping over ₹999, easy 7-day returns and secure checkout.",
  });
  const { products, productsLoading } = useShop();

  const { newest, bestSellers, men, women, kids } = useMemo(() => {
    const byDate = [...products].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    );
    const byDiscount = [...products].sort((a, b) => {
      const rateA = a.price ? (a.price - a.discountPrice) / a.price : 0;
      const rateB = b.price ? (b.price - b.discountPrice) / b.price : 0;
      return rateB - rateA;
    });
    return {
      newest: byDate.slice(0, 8),
      bestSellers: byDiscount.slice(0, 4),
      men: products
        .filter((p) => String(p.category || "").toUpperCase() === CATEGORY_ROUTES.mens)
        .slice(0, 4),
      women: products
        .filter((p) => String(p.category || "").toUpperCase() === CATEGORY_ROUTES.womens)
        .slice(0, 4),
      kids: products
        .filter((p) => String(p.category || "").toUpperCase() === CATEGORY_ROUTES.kids)
        .slice(0, 4),
    };
  }, [products]);

  return (
    <div>
      <Hero />
      <CategoryTiles />

      <Container className="py-6 sm:py-10">
        <SectionHead
          eyebrow="Just landed"
          title="New arrivals"
          subtitle="The most recently added pieces in the catalogue."
          align="left"
          action={
            <Link
              to="/shop"
                  className="-my-2 py-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
            >
              View all
            </Link>
          }
        />
        <div className="mt-8">
          <ProductRail items={newest} loading={productsLoading} />
        </div>
      </Container>

      <Offers />

      <Container className="py-6 sm:py-10">
        <SectionHead
          eyebrow="Biggest savings"
          title="Deepest discounts right now"
          subtitle="The biggest markdowns across the current catalogue."
          align="left"
        />
        <div className="mt-8">
          <ProductRail items={bestSellers} loading={productsLoading} />
        </div>
      </Container>

      <Container className="py-6 sm:py-10">
        <SectionHead
          eyebrow="Collections"
          title="Shop by category"
          align="left"
        />
        <div className="mt-8 flex flex-col gap-10 sm:gap-12">
          {[
            { label: "For Men", to: "/category/mens", items: men },
            { label: "For Women", to: "/category/womens", items: women },
            { label: "For Kids", to: "/category/kids", items: kids },
          ].map((group) => (
            <div key={group.label}>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-semibold">
                  {group.label}
                </h3>
                <Link
                  to={group.to}
              className="-my-2 py-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
                >
                  View all
                </Link>
              </div>
              <ProductRail
                items={group.items}
                loading={productsLoading}
                columns={COLLECTION_COLUMNS}
              />
            </div>
          ))}
        </div>
      </Container>

      <Newsletter />
    </div>
  );
}

export default Home;
