import { Link } from "react-router-dom";
import { ArrowRight, Percent, Tag } from "lucide-react";
import { Container } from "../UI/Primitives";
import { useReveal } from "../../hooks/useReveal";
import { currency, FREE_SHIPPING_THRESHOLD } from "../../lib/format";

export const Offers = () => {
  const ref = useReveal();

  return (
    <Container className="py-12 sm:py-16">
      <div
        ref={ref}
        className="reveal relative overflow-hidden rounded-[2rem] bg-ink px-6 py-12 text-white sm:px-12 lg:flex lg:items-center lg:justify-between lg:gap-10 lg:py-16"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-brand/30 blur-[90px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-white/10 blur-[80px]"
        />

        <div className="relative max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em]">
            <Tag size={13} className="text-brand" />
            Limited time
          </span>
          <h2 className="mt-5 font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            Up to <span className="text-brand">50% off</span> on bestsellers
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/60 sm:text-base">
            Apply code{" "}
            <span className="rounded-md bg-white/10 px-2 py-0.5 font-semibold text-white">
              SHOPPER10
            </span>{" "}
            at checkout for an extra 10% off your order. Free shipping on orders
            over {currency(FREE_SHIPPING_THRESHOLD)}.
          </p>
          <Link
            to="/shop"
            className="group mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-brand px-7 text-sm font-semibold text-white transition-all duration-300 hover:bg-brand-deep active:scale-95"
          >
            Check now
            <ArrowRight
              size={16}
              className="transition-transform duration-300 group-hover:translate-x-1"
            />
          </Link>
        </div>

        <div className="relative mt-8 grid grid-cols-3 gap-3 lg:mt-0 lg:w-80">
          {["50%", "30%", "10%"].map((value, i) => (
            <div
              key={value}
              className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center backdrop-blur"
              style={{ animationDelay: `${i * 90}ms` }}
            >
              <Percent size={16} className="mx-auto text-brand" />
              <p className="mt-2 font-display text-2xl font-bold">{value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wide text-white/50">
                Off
              </p>
            </div>
          ))}
        </div>
      </div>
    </Container>
  );
};
