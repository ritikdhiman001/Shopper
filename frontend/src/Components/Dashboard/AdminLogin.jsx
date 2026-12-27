import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login } from "../../lib/api";
import { toast } from "react-hot-toast";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { fieldClass, Spinner } from "../UI/Primitives";
import ThemeToggle from "../UI/ThemeToggle";
import { usePageMeta } from "../../hooks/usePageMeta";

const AdminLogin = () => {
  usePageMeta({ title: "Admin sign in", noindex: true });
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.email.trim() || !formData.password) {
      setError("Enter both an email and a password.");
      return;
    }

    try {
      setLoading(true);
<<<<<<< HEAD
      const res = await axios.post(import.meta.env.VITE_API_URL + "/login", formData);
=======
      const res = await login(formData);
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261

      const { token, user } = res;

      if (!token || !user) {
        const message =
          "The server did not return a usable session. Please try again.";
        setError(message);
        toast.error(message);
        return;
      }

      if (user.role !== "ADMIN") {
        const message = "This account is not an admin account.";
        setError(message);
        toast.error(message);
        return;
      }

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      window.dispatchEvent(new Event("auth-change"));

      navigate("/admin");
    } catch (err) {
      setError(err.message || "Login failed");
      toast.error(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center bg-mist px-4 py-12">
      <div className="absolute right-5 top-5">
        <ThemeToggle className="border border-line bg-surface" />
      </div>

      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink font-display text-xl font-bold text-on-ink">
            S
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
              Admin sign in
            </h1>
            <p className="mt-1 text-sm text-muted">
              Manage products, customers and orders.
            </p>
          </div>
        </div>

<<<<<<< HEAD
        <button
          type="submit"
          className={`h-15 bg-black active:scale-95 text-white rounded-xl mt-4 cursor-pointer font-medium text-[18px] ${loading ? "opacity-50 cursor-not-allowed" : ""
            }`}
=======
        <form
          onSubmit={handleSubmit}
          className="animate-rise rounded-3xl border border-line bg-surface p-7 shadow-[0_30px_80px_-50px_rgba(11,11,15,0.5)] sm:p-8"
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
        >
          <div className="flex flex-col gap-4">
            <label htmlFor="admin-email" className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                Admin email
              </span>
              <input
                id="admin-email"
                type="email"
                name="email"
                autoComplete="username"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="admin@shopper.com"
                className={fieldClass}
              />
            </label>

            <label htmlFor="admin-password" className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                Admin password
              </span>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  className={`${fieldClass} pr-12`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-ink"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>

            {error ? (
              <p className="rounded-xl bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-on-ink transition-all duration-200 hover:bg-ink-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Spinner className="h-4 w-4" /> Signing in…
                </>
              ) : (
                <>
                  <ShieldCheck size={17} /> Sign in
                </>
              )}
            </button>
          </div>

          <Link
            to="/"
            className="mt-5 block text-center text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            ← Back to store
          </Link>
        </form>
      </div>
    </div>
  );
};

export default AdminLogin;
