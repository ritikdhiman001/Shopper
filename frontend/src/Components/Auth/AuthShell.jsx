import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";

const FEATURES = [
  { Icon: Truck, label: "Fast 2–4 day delivery" },
  { Icon: ShieldCheck, label: "Secure UPI, card & COD" },
  { Icon: Star, label: "Loved by thousands" },
];

/**
 * Shared premium split layout for Login and Register.
 *
 * Left: a dark, animated brand panel (decorative, hidden on small screens).
 * Right: a focused form column. On desktop both columns are pinned to the
 * viewport height and the form column scrolls internally, so the page itself
 * never scrolls and the panels stay perfectly aligned. On mobile the layout
 * falls back to natural content height, letting the browser scroll smoothly
 * without clipping. All motion uses the shared animations, which the global
 * reduced-motion rules disable.
 */
export const AuthShell = ({ title, subtitle, children, footer }) => (
  <div className="min-h-screen bg-surface lg:grid lg:h-screen lg:grid-cols-2 lg:overflow-hidden xl:grid-cols-[1.05fr_1fr]">
    <aside
      aria-hidden="true"
      className="relative hidden overflow-hidden bg-panel text-white lg:flex lg:h-full lg:flex-col"
    >
      {/* Layered brand gradients + slow floating shapes for subtle depth. */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-brand/35 via-panel to-brand-solid/30" />
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand/30 blur-3xl animate-float-slow" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-brand-solid/30 blur-3xl animate-float-slow [animation-delay:1.6s]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.12)_1px,transparent_0)] [background-size:26px_26px] opacity-40" />

      <div className="relative z-10 flex h-full flex-col justify-between gap-6 p-8 xl:p-12">
        <Link
          to="/"
          className="inline-flex w-fit items-center gap-2.5 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15"
        >
          <span className="grid h-6 w-6 place-items-center rounded-lg bg-white font-display text-xs font-bold text-panel">
            S
          </span>
          Shopper
        </Link>

        <div className="animate-rise">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white/80">
            <Sparkles size={13} /> The smarter way to shop
          </p>
          <h2 className="mt-4 max-w-sm font-display text-4xl font-bold leading-[1.1] tracking-tight xl:text-[2.9rem]">
            Style that moves
            <span className="block bg-gradient-to-r from-brand to-amber-300 bg-clip-text text-transparent">
              with you.
            </span>
          </h2>
          <p className="mt-3.5 max-w-sm text-sm leading-relaxed text-white/70">
            Sign in to track orders in real time, save your favourites and check
            out in seconds — all in one place.
          </p>
        </div>

        {/* Floating product preview. Purely decorative. */}
        <div className="relative mx-auto w-full max-w-[19rem] animate-float-slow [animation-delay:0.8s]">
          <div className="absolute -right-3 -top-4 rotate-6 rounded-2xl bg-white/95 px-3 py-2 text-panel shadow-xl">
            <div className="flex items-center gap-1 text-amber-500">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} size={11} fill="currentColor" />
              ))}
            </div>
            <p className="mt-1 text-[10px] font-semibold">4.9 · 12k reviews</p>
          </div>
          <div className="rounded-3xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
            <div className="grid aspect-[16/10] place-items-center rounded-2xl bg-gradient-to-br from-white/25 to-white/5">
              <ShoppingBag size={48} className="text-white/90" />
            </div>
            <div className="mt-3.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-white">Everyday essentials</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-white/80">
                New drop
              </span>
            </div>
          </div>
          <div className="absolute -bottom-5 -left-4 -rotate-3 rounded-2xl bg-white/95 px-3 py-2 text-panel shadow-xl">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold">
              <Truck size={12} className="text-brand-solid" /> Out for delivery
            </div>
            <p className="mt-0.5 text-[10px] text-muted">Arriving today</p>
          </div>
        </div>

        <ul className="flex flex-wrap gap-2">
          {FEATURES.map(({ Icon, label }) => (
            <li
              key={label}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-white/80"
            >
              <Icon size={13} /> {label}
            </li>
          ))}
        </ul>
      </div>
    </aside>

    <main className="flex min-h-screen flex-col overflow-y-auto px-5 py-10 sm:px-8 sm:py-12 lg:h-full lg:min-h-0 lg:px-12 lg:py-10 xl:px-20">
      <div className="mx-auto my-auto w-full max-w-[26rem] animate-rise">
        <Link
          to="/"
          className="group inline-flex w-fit items-center gap-2 text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft
            size={16}
            className="transition-transform group-hover:-translate-x-1"
          />
          Back to store
        </Link>

        <div className="mt-7">
          {/* Compact brand mark for small screens. */}
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-ink font-display text-lg font-bold text-on-ink">
              S
            </span>
            <span className="font-display text-lg font-bold tracking-tight">
              Shopper
            </span>
          </div>

          <div className="mb-6 hidden h-12 w-12 place-items-center rounded-2xl bg-ink font-display text-xl font-bold text-on-ink lg:grid">
            S
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-[2.1rem]">
            {title}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-muted">{subtitle}</p>

          <div className="mt-8">{children}</div>
        </div>

        <p className="mt-7 text-sm text-muted">{footer}</p>
      </div>
    </main>
  </div>
);
