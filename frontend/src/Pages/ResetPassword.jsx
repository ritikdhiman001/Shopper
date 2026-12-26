import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock } from "lucide-react";
import { toast } from "react-hot-toast";
import { resetPassword } from "../lib/api";
import { Button } from "../Components/UI/Primitives";
import { AuthShell } from "./Login";
import { usePageMeta } from "../hooks/usePageMeta";

const field =
  "h-12 w-full rounded-2xl border border-line bg-surface pl-11 pr-12 text-sm outline-none transition-colors focus:border-ink";

const ResetPassword = () => {
  usePageMeta({
    title: "Choose a new password",
    description: "Set a new password for your Shopper account.",
  });

  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Use at least 6 characters");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match");
      return;
    }
    setLoading(true);
    try {
      await resetPassword(token, password);
      toast.success("Password updated. You can sign in now.");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.message || "Could not reset your password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Pick something you have not used before."
      footer={
        <>
          Back to{" "}
          <Link
            to="/login"
            className="font-semibold text-ink underline-offset-4 hover:underline"
          >
            login
          </Link>
        </>
      }
    >
      {!token ? (
        <div className="rounded-2xl border border-line bg-mist px-4 py-5 text-sm">
          <p className="font-semibold text-ink">This reset link is incomplete</p>
          <p className="mt-1 text-muted">
            Request a fresh link from the{" "}
            <Link to="/forgot-password" className="font-semibold text-brand-text underline-offset-4 hover:underline">
              forgot password
            </Link>{" "}
            page.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="relative">
            <label htmlFor="reset-password" className="sr-only">
              New password
            </label>
            <Lock
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
            />
            <input
              id="reset-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              placeholder="New password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={field}
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-faint transition-colors hover:text-ink"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          <div className="relative">
            <label htmlFor="reset-confirm" className="sr-only">
              Confirm password
            </label>
            <Lock
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
            />
            <input
              id="reset-confirm"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              placeholder="Confirm new password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className={field}
            />
          </div>

          {error ? (
            <p className="rounded-xl bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : null}

          <Button type="submit" size="lg" className="mt-2 w-full" disabled={loading}>
            {loading ? "Saving…" : "Update password"}
            {!loading ? <ArrowRight size={16} /> : null}
          </Button>
        </form>
      )}
    </AuthShell>
  );
};

export default ResetPassword;
