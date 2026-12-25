/** Friendly label for a payment provider recorded on an order. */
export const providerLabel = (provider) => {
  const key = String(provider || "").toLowerCase();
  if (key === "razorpay") return "Razorpay";
  if (key === "cod") return "Cash on delivery";
  if (key === "unknown") return "Other";
  return provider;
};
