import { useState } from "react";
import { Check, Mail } from "lucide-react";
import { Container } from "../UI/Primitives";
import { useReveal } from "../../hooks/useReveal";

export const Newsletter = () => {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const ref = useReveal();

  const submit = (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter a valid email address");
      return;
    }
    setError("");
    setDone(true);
    setEmail("");
  };

  return (
    <Container className="py-12 sm:py-16">
      <div
        ref={ref}
        className="reveal flex flex-col items-center gap-6 rounded-[2rem] border border-line bg-mist px-6 py-12 text-center sm:px-12"
      >
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink text-white">
          <Mail size={20} />
        </span>
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Get 10% off your first order
          </h2>
          <p className="mt-2 text-sm text-neutral-500">
            Join our list for early access to drops and members-only pricing.
          </p>
        </div>

        {done ? (
          <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-5 py-3 text-sm font-semibold text-emerald-700">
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
              className="h-12 w-full rounded-full border border-line bg-white px-5 text-sm outline-none transition-colors focus:border-ink"
            />
            <button
              type="submit"
              className="h-12 shrink-0 rounded-full bg-ink px-7 text-sm font-semibold text-white transition-all duration-200 hover:bg-ink-soft active:scale-95"
            >
              Subscribe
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
