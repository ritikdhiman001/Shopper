import { useEffect } from "react";
import { X } from "lucide-react";
import { FIELD_FOCUS_RING } from "../../lib/fieldStyles";

export const Container = ({ className = "", children }) => (
  <div className={`mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10 ${className}`}>
    {children}
  </div>
);

export const SectionHead = ({
  eyebrow,
  title,
  subtitle,
  action,
  align = "center",
}) => (
  <div
    className={`flex flex-col gap-3 ${
      align === "center" ? "items-center text-center" : "items-start text-left"
    }`}
  >
    {eyebrow ? (
      <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-text">
        {eyebrow}
      </span>
    ) : null}
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between w-full">
      <div className={align === "center" ? "flex flex-col items-center" : ""}>
        <h2 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-2 max-w-xl text-sm text-muted sm:text-base">
            {subtitle}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  </div>
);

export const Button = ({
  children,
  variant = "primary",
  size = "md",
  className = "",
  ...props
}) => {
  const variants = {
    primary:
      "bg-ink text-on-ink hover:bg-ink-soft active:scale-[0.97] disabled:bg-line disabled:text-faint disabled:scale-100 disabled:cursor-not-allowed",
    brand:
      "bg-brand-solid text-white hover:bg-brand-deep active:scale-[0.97] disabled:opacity-50 disabled:scale-100 disabled:cursor-not-allowed",
    outline:
      "border border-ink/15 bg-surface text-ink hover:border-ink hover:bg-mist active:scale-[0.97]",
    ghost: "text-ink hover:bg-mist active:scale-[0.97]",
    subtle: "bg-mist text-ink hover:bg-line active:scale-[0.97]",
  };
  const sizes = {
    sm: "h-9 px-4 text-sm",
    md: "h-11 px-6 text-sm",
    lg: "h-13 px-8 text-sm",
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

export const Badge = ({ children, tone = "neutral" }) => {
  const tones = {
    neutral: "bg-ink text-on-ink",
    brand: "bg-brand-solid text-white",
    soft: "bg-mist text-ink",
    success: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${tones[tone]}`}
    >
      {children}
    </span>
  );
};

export const Rating = ({ value, count }) => {
  const rating = Number(value);
  if (!Number.isFinite(rating) || rating <= 0) return null;

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: 5 }).map((_, i) => (
          <svg
            key={i}
            viewBox="0 0 20 20"
            className={`h-3.5 w-3.5 ${
              i < Math.round(rating) ? "fill-brand" : "fill-line"
            }`}
          >
            <path d="M10 1.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L10 14.9l-5.3 2.7 1-5.8L1.5 7.7l5.9-.9z" />
          </svg>
        ))}
      </span>
      <span className="text-xs font-medium text-muted">{rating}</span>
      {count ? <span className="text-xs text-faint">({count})</span> : null}
    </span>
  );
};

export const Skeleton = ({ className = "" }) => (
  <div className={`shimmer rounded-xl ${className}`} />
);

export const EmptyState = ({
  icon,
  title,
  description,
  action,
  headingLevel = 3,
}) => {
  const Heading = `h${headingLevel}`;
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-line bg-mist/50 px-6 py-16 text-center">
      {icon}
      <Heading className="font-display text-xl font-semibold text-ink">
        {title}
      </Heading>
      {description ? (
        <p className="max-w-sm text-sm text-muted">{description}</p>
      ) : null}
      {action}
    </div>
  );
};

export const Spinner = ({ className = "" }) => (
  <span
    aria-hidden="true"
    className={`inline-block h-5 w-5 animate-spin-slow rounded-full border-2 border-current border-t-transparent ${className}`}
  />
);

export const fieldClass =
  `h-11 w-full rounded-xl border border-line bg-surface px-4 text-sm text-ink outline-none transition-colors placeholder:text-faint ${FIELD_FOCUS_RING} disabled:cursor-not-allowed disabled:bg-mist disabled:text-faint`;

export const Input = ({ className = "", ...props }) => (
  <input className={`${fieldClass} ${className}`} {...props} />
);

export const Textarea = ({ className = "", ...props }) => (
  <textarea className={`${fieldClass} h-auto min-h-24 py-3 ${className}`} {...props} />
);

export const Field = ({ label, hint, error, children, className = "" }) => (
  <label className={`flex flex-col gap-1.5 ${className}`}>
    {label ? (
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </span>
    ) : null}
    {children}
    {error ? (
      <span className="text-xs font-medium text-red-600">{error}</span>
    ) : hint ? (
      <span className="text-xs text-faint">{hint}</span>
    ) : null}
  </label>
);

export const StatCard = ({ label, value, icon, className = "" }) => (
  <div
    className={`rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-ink/20 ${className}`}
  >
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-semibold uppercase tracking-wide text-faint">
        {label}
      </span>
      {icon ? (
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-mist text-ink">
          {icon}
        </span>
      ) : null}
    </div>
    <p className="mt-3 font-display text-2xl font-bold text-ink">{value}</p>
  </div>
);

export const Modal = ({
  open,
  onClose,
  title,
  children,
  footer,
  maxWidth = "max-w-lg",
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 animate-fade bg-overlay backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative w-full ${maxWidth} animate-panel-in overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl motion-reduce:animate-none`}
      >
        {title ? (
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <X size={18} />
            </button>
          </div>
        ) : null}
        <div className="max-h-[80vh] overflow-y-auto">{children}</div>
        {footer ? (
          <div className="border-t border-line px-5 py-4">{footer}</div>
        ) : null}
      </div>
    </div>
  );
};
