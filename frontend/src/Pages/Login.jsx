import { FIELD_FOCUS_RING } from "../lib/fieldStyles";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { toast } from "react-hot-toast";
import { login, hasExpiredSession, clearSession } from "../lib/api";
import { Button } from "../Components/UI/Primitives";
import { AuthShell } from "../Components/Auth/AuthShell";
import { AuthField } from "../Components/Auth/AuthField";
import { usePageMeta } from "../hooks/usePageMeta";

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
<<<<<<< HEAD
      const res = await axios.post(
        import.meta.env.VITE_API_URL + "/login",
        loginData,
      );

      localStorage.setItem("token", res.data.token);
      localStorage.setItem("user", JSON.stringify(res.data.user));
      toast.success(res.data.message);
      navigate("/");
    } catch (error) {
      toast.error(error.response?.data?.message || "Login failed");
=======
      const res = await login(credentials);
      localStorage.setItem("token", res.token);
      localStorage.setItem("user", JSON.stringify(res.user));
      window.dispatchEvent(new Event("auth-change"));
      toast.success(res.message || "Welcome back");
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || "Login failed");
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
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
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {from.startsWith("/checkout") ? (
          <p className="rounded-xl bg-mist px-4 py-2.5 text-xs font-medium text-muted">
            Sign in to continue to checkout. Your cart is saved.
          </p>
        ) : null}

        <AuthField
          id="login-email"
          label="Email address"
          Icon={Mail}
          type="email"
          required
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={credentials.email}
          onChange={(e) =>
            setCredentials((p) => ({ ...p, email: e.target.value }))
          }
        />

        <AuthField
          id="login-password"
          label="Password"
          Icon={Lock}
          type={showPassword ? "text" : "password"}
          required
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={credentials.password}
          onChange={(e) =>
            setCredentials((p) => ({ ...p, password: e.target.value }))
          }
          inputClassName="pr-12"
          rightSlot={
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((v) => !v)}
              className={`absolute right-3.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-faint transition-colors hover:text-ink ${FIELD_FOCUS_RING}`}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
        />

        {error ? (
          <p className="rounded-xl bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          size="lg"
          className="mt-1 w-full shadow-lg shadow-ink/10"
          disabled={loading}
        >
          {loading ? "Logging in…" : "Login"}
          {!loading ? <ArrowRight size={16} /> : null}
        </Button>
      </form>
    </AuthShell>
  );
}

export default Login;
