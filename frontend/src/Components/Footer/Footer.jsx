import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronDown,
  CreditCard,
  MessageCircle,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { Container } from "../UI/Primitives";
import Collapse from "../UI/Collapse";
import { currency, FREE_SHIPPING_THRESHOLD } from "../../lib/format";

const COLUMNS = [
  {
    title: "Shop",
    links: [
      { label: "Men", to: "/category/mens" },
      { label: "Women", to: "/category/womens" },
      { label: "Kids", to: "/category/kids" },
      { label: "All products", to: "/shop" },
      { label: "Wishlist", to: "/wishlist" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "My orders", to: "/orders" },
      { label: "Login", to: "/login" },
      { label: "Create account", to: "/signup" },
      { label: "Admin dashboard", to: "/adminlogin" },
    ],
  },
];

const Footer = () => {
  const [open, setOpen] = useState(null);
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 border-t border-white/10 bg-panel text-white">
      <Container className="pt-14 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:pr-8">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-solid font-display text-lg font-bold">
                S
              </span>
              <span className="font-display text-xl font-bold">SHOPPER</span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/55">
              Everyday essentials and trend-led fashion for men, women and kids.
              Free shipping over {currency(FREE_SHIPPING_THRESHOLD)} and easy
              7-day returns.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {[
                { Icon: CreditCard, label: "UPI, cards & COD accepted" },
                { Icon: ShieldCheck, label: "Secure checkout" },
                {
                  Icon: Truck,
                  label: `Free shipping over ${currency(FREE_SHIPPING_THRESHOLD)}`,
                },
              ].map(({ Icon, label }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white/70"
                >
                  <Icon size={13} />
                  {label}
                </span>
              ))}
            </div>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <button
                type="button"
                onClick={() => setOpen(open === col.title ? null : col.title)}
                className="-my-2 flex w-full items-center justify-between py-2 font-display text-sm font-semibold uppercase tracking-[0.18em] text-white/80 md:my-0 md:block md:py-0"
              >
                {col.title}
                <ChevronDown
                  size={16}
                  className={`transition-transform md:hidden ${
                    open === col.title ? "rotate-180" : ""
                  }`}
                />
              </button>
              <Collapse
                open={open === col.title}
                className="mt-4 md:grid-rows-[1fr]"
                innerClassName="md:overflow-visible"
              >
                <ul className="flex flex-col gap-2.5 text-sm text-white/55">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        to={link.to}
                        className="transition-colors hover:text-brand"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Collapse>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-3 border-t border-white/10 pt-8 sm:grid-cols-3">
          {[
            {
              Icon: Truck,
              title: "Free shipping",
              text: `On orders over ${currency(FREE_SHIPPING_THRESHOLD)}`,
            },
            { Icon: CreditCard, title: "Secure payments", text: "UPI, cards & COD" },
            { Icon: MessageCircle, title: "24/7 support", text: "We reply within a day" },
          ].map(({ Icon, title, text }) => (
            <div key={title} className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-white/10">
                <Icon size={17} />
              </span>
              <div>
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-xs text-white/50">{text}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-white/45 sm:flex-row">
          <p>© {year} Shopper. All rights reserved.</p>
          <p>Designed for fast, modern shopping everywhere.</p>
        </div>
      </Container>
    </footer>
  );
};

export default Footer;
