import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Mail } from "lucide-react";
import { forgotPassword } from "../lib/api";
import { Button } from "../Components/UI/Primitives";
import { AuthShell } from "./Login";
import { usePageMeta } from "../hooks/usePageMeta";

const field =
  "h-12 w-full rounded-2xl border border-line bg-surface pl-11 pr-4 text-sm outline-none transition-colors focus:border-ink";

const ForgotPassword = () => {
  usePageMeta({
    title: "Forgot password",
    description: "Request a secure password reset link for your Shopper account.",
  });

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message || "Could not request a reset link");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email address you use for Shopper and we will send a secure link."
      footer={
        <>
          Remembered it?{" "}
          <Link
            to="/login"
            className="font-semibold text-ink underline-offset-4 hover:underline"
          >
            Back to login
          </Link>
        </>
      }
    >
      {sent ? (
        <div className="rounded-2xl border border-line bg-mist px-4 py-5 text-sm text-ink">
          <p className="font-semibold">Check your inbox</p>
          <p className="mt-1 text-muted">
            If an account exists for {email.trim()}, a reset link is on its way.
            The link expires in 60 minutes.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="relative">
            <label htmlFor="forgot-email" className="sr-only">
              Email address
            </label>
            <Mail
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
            />
            <input
              id="forgot-email"
              type="email"
              required
              autoComplete="email"
              placeholder="Email address"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={field}
            />
          </div>

          {error ? (
            <p className="rounded-xl bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : null}

          <Button type="submit" size="lg" className="mt-2 w-full" disabled={loading}>
            {loading ? "Sending…" : "Send reset link"}
            {!loading ? <ArrowRight size={16} /> : null}
          </Button>
        </form>
      )}
    </AuthShell>
  );
};

export default ForgotPassword;
