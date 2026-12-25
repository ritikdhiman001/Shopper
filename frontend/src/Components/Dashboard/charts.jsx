import { useId, useMemo, useRef, useState } from "react";
import { formatBucketLabel, formatCompactINR } from "../../lib/chartFormat";

const niceCeil = (value) => {
  if (!(value > 0)) return 1;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const scaled = value / base;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const step = steps.find((s) => scaled <= s) || 10;
  return step * base;
};

/**
 * Responsive, dependency-free trend chart.
 *
 * `variant="area"` draws revenue as a filled line; `variant="bars"` draws
 * order counts as columns. Both share the same hover tooltip and axis logic.
 */
export const TrendChart = ({
  data = [],
  valueKey = "revenue",
  interval = "day",
  variant = "area",
  label = "Revenue",
  formatValue = formatCompactINR,
  formatAxis = formatCompactINR,
  className = "",
}) => {
  const [active, setActive] = useState(null);
  const svgRef = useRef(null);
  const gradientId = useId().replace(/:/g, "");

  const W = 720;
  const H = 240;
  const padL = 54;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = data.length;

  const values = useMemo(
    () => data.map((point) => Number(point[valueKey]) || 0),
    [data, valueKey],
  );
  const niceMax = useMemo(() => niceCeil(Math.max(...values, 1)), [values]);

  const xAt = (index) =>
    padL + (n <= 1 ? plotW / 2 : (index / (n - 1)) * plotW);
  const yAt = (value) => padT + plotH - (value / niceMax) * plotH;

  const linePath = useMemo(() => {
    if (!n) return "";
    return values
      .map(
        (value, index) =>
          `${index === 0 ? "M" : "L"}${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)}`,
      )
      .join(" ");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, n, niceMax, plotW, plotH]);

  const areaPath = useMemo(() => {
    if (!n) return "";
    const bottom = padT + plotH;
    return `${linePath} L${xAt(n - 1).toFixed(1)} ${bottom} L${padL} ${bottom} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linePath, n, plotH]);

  const ticks = useMemo(
    () => Array.from({ length: 5 }, (_, i) => (niceMax / 4) * i),
    [niceMax],
  );

  const labelEvery = Math.max(1, Math.ceil(n / 6));

  const onMove = (event) => {
    if (!n || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const xView = ((event.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < n; i += 1) {
      const distance = Math.abs(xAt(i) - xView);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    setActive(best);
  };

  if (!n) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl bg-mist/60 text-sm text-muted">
        No data for this period
      </div>
    );
  }

  const activeX = active == null ? 0 : xAt(active);
  const activeValue = active == null ? 0 : values[active];
  const activeY = yAt(activeValue);
  const tooltipLeft = Math.min(88, Math.max(12, (activeX / W) * 100));
  const slotW = plotW / n;
  const barW = Math.max(3, Math.min(40, slotW * 0.56));

  return (
    <div className={`relative ${className}`}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="h-56 w-full touch-none select-none"
        role="img"
        aria-label={`${label} trend chart`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setActive(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tickValue, index) => {
          const y = yAt(tickValue);
          return (
            <g key={index}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                className="stroke-line"
                strokeWidth="1"
                strokeDasharray={index === 0 ? "0" : "3 5"}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-faint text-[10px]"
              >
                {formatAxis(Math.round(tickValue))}
              </text>
            </g>
          );
        })}

        {variant === "area" ? (
          <>
            <path d={areaPath} fill={`url(#${gradientId})`} />
            <path
              d={linePath}
              fill="none"
              className="stroke-brand"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        ) : (
          values.map((value, index) => {
            const height = Math.max(
              0,
              padT + plotH - yAt(value),
            );
            const x = padL + slotW * index + (slotW - barW) / 2;
            return (
              <rect
                key={index}
                x={x}
                y={padT + plotH - height}
                width={barW}
                height={height}
                rx={Math.min(4, barW / 2)}
                className="fill-brand"
                opacity={active === index ? 1 : 0.45}
              />
            );
          })
        )}

        {data.map((point, index) => {
          if (index % labelEvery !== 0 && index !== n - 1) return null;
          return (
            <text
              key={point.bucket}
              x={xAt(index)}
              y={H - 8}
              textAnchor="middle"
              className="fill-faint text-[10px]"
            >
              {formatBucketLabel(point.bucket, interval)}
            </text>
          );
        })}

        {active != null ? (
          <g>
            <line
              x1={activeX}
              x2={activeX}
              y1={padT}
              y2={padT + plotH}
              className="stroke-line"
              strokeWidth="1"
            />
            <circle
              cx={activeX}
              cy={activeY}
              r="4.5"
              className="fill-brand stroke-surface"
              strokeWidth="2"
            />
          </g>
        ) : null}
      </svg>

      {active != null ? (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-xl border border-line bg-surface px-3 py-2 text-left shadow-lg"
          style={{ left: `${tooltipLeft}%`, top: `${(activeY / H) * 100}%` }}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-faint">
            {formatBucketLabel(data[active].bucket, interval)}
          </p>
          <p className="text-sm font-bold text-ink">
            {formatValue(values[active])}
          </p>
        </div>
      ) : null}
    </div>
  );
};

export default TrendChart;
