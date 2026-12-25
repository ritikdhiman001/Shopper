import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Hero } from "../Components/Hero/Hero";
import { CategoryTiles } from "../Components/CategoryTiles/CategoryTiles";
import { Offers } from "../Components/Offers/Offers";
import { Newsletter } from "../Components/Newsletter/Newsletter";
import { ProductRail } from "../Components/ProductGrid/ProductGrid";
import { Container, SectionHead } from "../Components/UI/Primitives";
import { useShop } from "../Context/ShopState";

function Home() {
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
      men: products.filter((p) => p.category === "MEN").slice(0, 4),
      women: products.filter((p) => p.category === "WOMEN").slice(0, 4),
      kids: products.filter((p) => p.category === "KIDS").slice(0, 4),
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
          subtitle="Fresh drops added weekly — shop the latest styles first."
          align="left"
          action={
            <Link
              to="/shop"
              className="text-sm font-semibold text-ink underline-offset-4 hover:underline"
            >
              View all
            </Link>
          }
        />
        <div className="mt-7">
          <ProductRail items={newest} loading={productsLoading} />
        </div>
      </Container>

      <Offers />

      <Container className="py-6 sm:py-10">
        <SectionHead
          eyebrow="Best sellers"
          title="Trending right now"
          subtitle="The pieces our customers keep coming back for."
          align="left"
        />
        <div className="mt-7">
          <ProductRail items={bestSellers} loading={productsLoading} />
        </div>
      </Container>

      <Container className="py-6 sm:py-10">
        <SectionHead
          eyebrow="Collections"
          title="Shop by category"
          align="left"
        />
        <div className="mt-7 flex flex-col gap-10">
          {[
            { label: "For Men", to: "/category/mens", items: men },
            { label: "For Women", to: "/category/womens", items: women },
            { label: "For Kids", to: "/category/kids", items: kids },
          ].map((group) => (
            <div key={group.label}>
              <div className="mb-5 flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold">
                  {group.label}
                </h3>
                <Link
                  to={group.to}
                  className="text-sm font-semibold text-ink underline-offset-4 hover:underline"
                >
                  View all
                </Link>
              </div>
              <ProductRail items={group.items} loading={productsLoading} />
            </div>
          ))}
        </div>
      </Container>

      <Newsletter />
    </div>
  );
}

export default Home;
