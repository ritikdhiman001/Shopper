import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { toast } from "react-hot-toast";
import { login, hasExpiredSession, clearSession } from "../lib/api";
import { Button } from "../Components/UI/Primitives";
import { usePageMeta } from "../hooks/usePageMeta";

export const AuthShell = ({ title, subtitle, children, footer }) => (
  <div className="relative min-h-screen overflow-hidden bg-mist px-4 py-10 sm:py-16">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand/15 blur-[100px] animate-float-slow"
    />
    <div className="relative mx-auto w-full max-w-md">
      <Link
        to="/"
        className="group inline-flex items-center gap-2 text-sm font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft
          size={16}
          className="transition-transform group-hover:-translate-x-1"
        />
        Back to store
      </Link>

      <div className="mt-6 animate-rise rounded-3xl border border-line bg-surface p-7 shadow-[0_30px_80px_-50px_rgba(11,11,15,0.5)] sm:p-10">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-ink font-display text-lg font-bold text-on-ink">
          S
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
        <div className="mt-7">{children}</div>
      </div>

      <p className="mt-5 text-center text-sm text-muted">{footer}</p>
    </div>
  </div>
);

const field =
  "h-12 w-full rounded-2xl border border-line bg-surface pl-11 pr-4 text-sm outline-none transition-colors focus:border-ink";

function Login() {
  usePageMeta({
    title: "Login",
    description:
      "Sign in to Shopper to track orders, save favourites and check out faster.",
  });
  const [credentials, setCredentials] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  // Return the shopper to where they asked to sign in (for example a product
  // they were reviewing), but never to an off-site URL from router state.
  const from =
    typeof location.state?.from === "string" &&
    location.state.from.startsWith("/") &&
    !location.state.from.startsWith("//")
      ? location.state.from
      : "/";

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;
    // An expired token must not leave the shopper stuck on a signed-in-looking
    // UI — clear it and let them sign in again.
    if (hasExpiredSession()) {
      clearSession();
      return;
    }
    navigate(from, { replace: true });
  }, [navigate, from]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await login(credentials);
      localStorage.setItem("token", res.token);
      localStorage.setItem("user", JSON.stringify(res.user));
      window.dispatchEvent(new Event("auth-change"));
      toast.success(res.message || "Welcome back");
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Login to track orders, save favourites and check out faster."
      footer={
        <>
          New to Shopper?{" "}
          <Link
            to="/signup"
            state={{ from }}
            className="font-semibold text-ink underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {from.startsWith("/checkout") ? (
          <p className="rounded-xl bg-mist px-4 py-2.5 text-xs font-medium text-muted">
            Sign in to continue to checkout. Your cart is saved.
          </p>
        ) : null}
        <div className="relative">
          <label htmlFor="login-email" className="sr-only">
            Email address
          </label>
          <Mail
            size={16}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            id="login-email"
            type="email"
            required
            name="email"
            autoComplete="email"
            placeholder="Email address"
            value={credentials.email}
            onChange={(e) =>
              setCredentials((p) => ({ ...p, email: e.target.value }))
            }
            className={field}
          />
        </div>
        <div className="relative">
          <label htmlFor="login-password" className="sr-only">
            Password
          </label>
          <Lock
            size={16}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            id="login-password"
            type={showPassword ? "text" : "password"}
            required
            name="password"
            autoComplete="current-password"
            placeholder="Password"
            value={credentials.password}
            onChange={(e) =>
              setCredentials((p) => ({ ...p, password: e.target.value }))
            }
            className={`${field} pr-12`}
          />
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-faint transition-colors hover:text-ink"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {error ? (
          <p className="rounded-xl bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-xs font-semibold text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" size="lg" className="mt-2 w-full" disabled={loading}>
          {loading ? "Logging in…" : "Login"}
          {!loading ? <ArrowRight size={16} /> : null}
        </Button>
      </form>
    </AuthShell>
  );
}

export default Login;
