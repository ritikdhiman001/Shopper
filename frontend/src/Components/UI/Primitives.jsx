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
      <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand">
        {eyebrow}
      </span>
    ) : null}
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between w-full">
      <div className={align === "center" ? "flex flex-col items-center" : ""}>
        <h2 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-2 max-w-xl text-sm text-neutral-500 sm:text-base">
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
      "bg-ink text-white hover:bg-ink-soft active:scale-[0.97] disabled:bg-neutral-300",
    brand:
      "bg-brand text-white hover:bg-brand-deep active:scale-[0.97] disabled:bg-neutral-300",
    outline:
      "border border-ink/15 bg-white text-ink hover:border-ink hover:bg-mist active:scale-[0.97]",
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
    neutral: "bg-ink text-white",
    brand: "bg-brand text-white",
    soft: "bg-mist text-ink",
    success: "bg-emerald-50 text-emerald-700",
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
              i < Math.round(rating) ? "fill-brand" : "fill-neutral-200"
            }`}
          >
            <path d="M10 1.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L10 14.9l-5.3 2.7 1-5.8L1.5 7.7l5.9-.9z" />
          </svg>
        ))}
      </span>
      <span className="text-xs font-medium text-neutral-500">{rating}</span>
      {count ? <span className="text-xs text-neutral-400">({count})</span> : null}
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
}) => (
  <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-line bg-mist/50 px-6 py-16 text-center">
    {icon}
    <h3 className="font-display text-xl font-semibold text-ink">{title}</h3>
    {description ? (
      <p className="max-w-sm text-sm text-neutral-500">{description}</p>
    ) : null}
    {action}
  </div>
);
