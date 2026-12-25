import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { Container } from "../UI/Primitives";
import { useReveal } from "../../hooks/useReveal";
import { optimizeImage, srcSet } from "../../lib/image";
import { currency, FREE_SHIPPING_THRESHOLD } from "../../lib/format";

const HERO_IMAGE =
  "https://res.cloudinary.com/dpqggtyjw/image/upload/v1774426785/Blur_rbdte1.png";

const STATS = [
  { value: "120K+", label: "Happy customers" },
  { value: "4.9/5", label: "Average rating" },
  { value: "2 days", label: "Average delivery" },
];

export const Hero = () => {
  const ref = useReveal({ threshold: 0.05 });

  return (
    <section className="relative overflow-hidden bg-mist">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-brand/15 blur-[120px] animate-float-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 right-0 h-[460px] w-[460px] rounded-full bg-ink/10 blur-[130px]"
      />

      <Container className="relative py-14 sm:py-20 lg:py-24">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-6">
          <div ref={ref} className="reveal">
            <span className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink">
              <Sparkles size={13} className="text-brand" />
              New season drop
            </span>

            <h1 className="mt-5 font-display text-[2.6rem] font-bold leading-[1.03] tracking-tight text-ink sm:text-6xl lg:text-[4.2rem]">
              Style that moves
              <span className="relative ml-3 inline-block text-brand">
                with you.
                <svg
                  viewBox="0 0 220 12"
                  className="absolute -bottom-1 left-0 w-full"
                  aria-hidden="true"
                >
                  <path
                    d="M2 8c40-6 110-8 216-3"
                    stroke="currentColor"
                    strokeWidth="3"
                    fill="none"
                    strokeLinecap="round"
                    className="opacity-60"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-6 max-w-lg text-base leading-relaxed text-neutral-600 sm:text-lg">
              Curated everyday wear and trend-led drops for men, women and kids.
              Free shipping over {currency(FREE_SHIPPING_THRESHOLD)}, 7-day
              returns, and secure checkout.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/shop"
                className="group inline-flex h-12 items-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-white transition-all duration-300 hover:bg-ink-soft active:scale-95"
              >
                Shop all products
                <ArrowRight
                  size={16}
                  className="transition-transform duration-300 group-hover:translate-x-1"
                />
              </Link>
              <Link
                to="/category/womens"
                className="inline-flex h-12 items-center rounded-full border border-ink/15 bg-white px-7 text-sm font-semibold text-ink transition-all duration-300 hover:border-ink active:scale-95"
              >
                Explore collections
              </Link>
            </div>

            <div className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-6">
              {STATS.map((stat) => (
                <div key={stat.label}>
                  <p className="font-display text-xl font-bold text-ink sm:text-2xl">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 text-[11px] uppercase tracking-wide text-neutral-500">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative animate-rise [animation-delay:120ms]">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              <div
                aria-hidden="true"
                className="absolute inset-8 rounded-[3rem] bg-gradient-to-br from-brand/25 via-transparent to-ink/10 blur-2xl"
              />
              <img
                src={optimizeImage(HERO_IMAGE, 800)}
                srcSet={srcSet(HERO_IMAGE, [500, 800, 1200])}
                alt="Featured collection"
                width={760}
                height={900}
                fetchPriority="high"
                decoding="async"
                className="relative w-full animate-float-slow object-contain drop-shadow-2xl"
              />

              <div className="absolute -left-2 top-6 hidden animate-pop rounded-2xl border border-line bg-white/90 px-4 py-3 shadow-lg backdrop-blur sm:block">
                <p className="text-[11px] uppercase tracking-wide text-neutral-500">
                  Bestseller
                </p>
                <p className="font-display text-lg font-bold text-ink">
                  Urban Edit
                </p>
              </div>

              <div className="absolute -bottom-2 right-2 hidden animate-pop rounded-2xl border border-line bg-white/90 px-4 py-3 shadow-lg backdrop-blur [animation-delay:200ms] sm:block">
                <div className="flex items-center gap-2 text-emerald-600">
                  <ShieldCheck size={16} />
                  <span className="text-xs font-semibold">100% secure</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-neutral-500">
                  <Truck size={16} />
                  <span className="text-xs">Fast delivery</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
};
