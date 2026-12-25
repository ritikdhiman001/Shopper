import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login } from "../../lib/api";
import { toast } from "react-hot-toast";
import { Eye, EyeOff } from "lucide-react";

const AdminLogin = () => {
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
      const res = await login(formData);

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
    <div className="flex min-h-screen w-full items-center justify-center bg-gray-50 p-4">
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-md flex-col gap-5 rounded-3xl border border-gray-100 bg-white p-8 shadow-xl"
      >
        <div className="text-center">
          <h1 className="text-2xl font-bold md:text-3xl">Welcome back admin</h1>
          <p className="mt-1 text-sm text-gray-500">
            Sign in with an admin account to manage the store.
          </p>
        </div>

        <div>
          <label htmlFor="admin-email" className="text-sm font-medium">
            Admin email
          </label>
          <input
            id="admin-email"
            type="email"
            name="email"
            autoComplete="username"
            required
            value={formData.email}
            onChange={handleChange}
            placeholder="admin@shopper.com"
            className="mt-1 h-12 w-full rounded-xl border border-[#c3c3c3] px-4 text-base text-[#5c5c5c] outline-none transition-all focus:border-black focus:ring-1 focus:ring-black md:h-14 md:text-lg"
          />
        </div>

        <div>
          <label htmlFor="admin-password" className="text-sm font-medium">
            Admin password
          </label>
          <div className="relative">
            <input
              id="admin-password"
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              required
              value={formData.password}
              onChange={handleChange}
              className="mt-1 h-12 w-full rounded-xl border border-[#c3c3c3] px-4 pr-12 text-base text-[#5c5c5c] outline-none transition-all focus:border-black focus:ring-1 focus:ring-black md:h-14 md:text-lg"
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer text-gray-500"
            >
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
        </div>

        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-600">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="mt-2 h-12 cursor-pointer rounded-xl bg-black text-lg font-medium text-white transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 md:h-14"
        >
          {loading ? "Logging in…" : "Login"}
        </button>

        <Link
          to="/"
          className="text-center text-xs font-medium text-gray-500 underline-offset-4 hover:underline"
        >
          ← Back to store
        </Link>
      </form>
    </div>
  );
};

export default AdminLogin;
