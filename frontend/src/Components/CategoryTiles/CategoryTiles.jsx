import { Link } from "react-router-dom";
import { useMemo } from "react";
import { ArrowUpRight } from "lucide-react";
import { Container } from "../UI/Primitives";
import { useReveal } from "../../hooks/useReveal";
import { useShop } from "../../Context/ShopState";
import { optimizeImage } from "../../lib/image";

const CATEGORIES = [
  {
    key: "MEN",
    to: "/category/mens",
    title: "Men",
    caption: "Sharp essentials",
    tone: "from-ink/80",
  },
  {
    key: "WOMEN",
    to: "/category/womens",
    title: "Women",
    caption: "Everyday edit",
    tone: "from-brand/75",
  },
  {
    key: "KIDS",
    to: "/category/kids",
    title: "Kids",
    caption: "Play-time style",
    tone: "from-ink-soft/80",
  },
];

export const CategoryTiles = () => {
  const ref = useReveal();
  const { products } = useShop();

  // Resolve each category image once instead of scanning the product list
  // twice per tile on every render.
  const categoryImages = useMemo(() => {
    const map = {};
    for (const product of products) {
      if (!map[product.category] && product.image) {
        map[product.category] = optimizeImage(product.image, 700);
      }
    }
    return map;
  }, [products]);

  return (
    <Container className="py-12 sm:py-16">
      <div ref={ref} className="reveal">
        <div className="flex flex-col gap-2 text-center">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
            Shop by category
          </span>
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Find your fit
          </h2>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {CATEGORIES.map((tile, i) => (
            <Link
              key={tile.key}
              to={tile.to}
              className="group relative flex aspect-[4/3] items-end overflow-hidden rounded-3xl border border-line bg-mist p-6 transition-transform duration-300 hover:-translate-y-1"
              style={{ animationDelay: `${i * 90}ms` }}
            >
              {categoryImages[tile.key] ? (
                <img
                  src={categoryImages[tile.key]}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover object-top opacity-95 transition-transform duration-[900ms] group-hover:scale-110"
                />
              ) : null}
              <div
                className={`absolute inset-0 bg-gradient-to-t ${tile.tone} via-ink/25 to-transparent`}
              />
              <div className="relative flex w-full items-end justify-between">
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    {tile.title}
                  </h3>
                  <p className="mt-1 text-xs uppercase tracking-wide text-white/70">
                    {tile.caption}
                  </p>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition-all duration-300 group-hover:bg-brand-solid">
                  <ArrowUpRight size={18} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </Container>
  );
};
