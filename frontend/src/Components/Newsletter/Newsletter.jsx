import { FIELD_FOCUS_RING } from "../../lib/fieldStyles";
import { useState } from "react";
import { Check, LoaderCircle, Mail } from "lucide-react";
import { Container } from "../UI/Primitives";
import { useReveal } from "../../hooks/useReveal";
import { subscribeNewsletter } from "../../lib/api";

export const Newsletter = () => {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const ref = useReveal();

  const submit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter a valid email address");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await subscribeNewsletter(email.trim());
      setDone(true);
      setEmail("");
      if (res?.message) setError("");
    } catch (err) {
      setError(err.message || "We could not subscribe you. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container className="py-12 sm:py-16">
      <div
        ref={ref}
        className="reveal flex flex-col items-center gap-6 rounded-[2rem] border border-line bg-mist px-6 py-12 text-center sm:px-12"
      >
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink text-on-ink">
          <Mail size={20} />
        </span>
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Join the list
          </h2>
          <p className="mt-2 text-sm text-muted">
            Be first to hear about new drops. Use code{" "}
            <span className="font-semibold text-ink">SHOPPER10</span> at
            checkout for 10% off your order.
          </p>
        </div>

        {done ? (
          <p className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-5 py-3 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
            <Check size={16} /> You&apos;re on the list. Welcome in!
          </p>
        ) : (
          <form
            onSubmit={submit}
            className="flex w-full max-w-md flex-col gap-2 sm:flex-row"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
              placeholder="you@example.com"
              aria-label="Email address"
              aria-invalid={Boolean(error)}
              className={`h-12 w-full rounded-full border border-line bg-surface px-5 text-sm outline-none transition-colors ${FIELD_FOCUS_RING}`}
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-on-ink transition-all duration-200 hover:bg-ink-soft active:scale-95 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <LoaderCircle size={15} className="animate-spin" />
                  Subscribing
                </>
              ) : (
                "Subscribe"
              )}
            </button>
          </form>
        )}

        {error ? (
          <p className="-mt-2 text-sm font-medium text-red-600">{error}</p>
        ) : null}
      </div>
    </Container>
  );
};
