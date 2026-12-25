/** Compact rupee label for chart axes and tooltips. */
export const formatCompactINR = (value) => {
  const n = Number(value) || 0;
  if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(1)}Cr`;
  if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(1)}L`;
  if (n >= 1_000) return `₹${Math.round(n / 1_000)}k`;
  return `₹${Math.round(n)}`;
};

/** Human label for an aggregation bucket (`YYYY-MM-DD`). */
export const formatBucketLabel = (bucket, interval) => {
  const date = new Date(`${bucket}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return bucket;
  if (interval === "year") return String(date.getUTCFullYear());
  if (interval === "month") {
    return date.toLocaleDateString("en-IN", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
  }
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
};
