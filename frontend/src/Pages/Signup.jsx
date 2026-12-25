import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Home, Lock, Mail, Phone, User } from "lucide-react";
import { toast } from "react-hot-toast";
import { register } from "../lib/api";
import { Button } from "../Components/UI/Primitives";
import { AuthShell } from "./Login";
import { usePageMeta } from "../hooks/usePageMeta";

const field =
  "h-12 w-full rounded-2xl border bg-surface pl-11 pr-4 text-sm outline-none transition-colors focus:border-ink";

const FIELDS = [
  { name: "name", label: "Full name", Icon: User, type: "text" },
  { name: "email", label: "Email address", Icon: Mail, type: "email" },
  { name: "phone", label: "Phone number", Icon: Phone, type: "tel" },
  { name: "address", label: "Address", Icon: Home, type: "text" },
];

function Signup() {
  usePageMeta({
    title: "Create account",
    description:
      "Join Shopper for faster checkout, order tracking and member-only offers.",
  });
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const navigate = useNavigate();
  const location = useLocation();
  // Return the shopper to the checkout (or other flow) that sent them here.
  const from =
    typeof location.state?.from === "string" &&
    location.state.from.startsWith("/") &&
    !location.state.from.startsWith("//")
      ? location.state.from
      : "/";

  const validate = () => {
    const next = {};
    if (formData.name.trim().length < 2) next.name = "Enter your full name";
    if (!/^\S+@\S+\.\S+$/.test(formData.email.trim()))
      next.email = "Enter a valid email";
    if (!/^\d{10}$/.test(formData.phone.replace(/\s/g, "")))
      next.phone = "Enter a 10-digit phone";
    if (formData.address.trim().length < 5)
      next.address = "Enter a valid delivery address";
    if (formData.password.length < 6)
      next.password = "Use at least 6 characters";
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    setLoading(true);
    try {
      const res = await register({
        ...formData,
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.replace(/\s/g, ""),
        address: formData.address.trim(),
      });
      toast.success(res.message || "Account created");
      if (res.token) {
        localStorage.setItem("token", res.token);
        localStorage.setItem("user", JSON.stringify(res.user));
        window.dispatchEvent(new Event("auth-change"));
        navigate(from, { replace: true });
      } else {
        navigate("/login", { state: { from } });
      }
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Join Shopper for faster checkout, order tracking and member pricing."
      footer={
        <>
          Already have an account?{" "}
          <Link
            to="/login"
            state={{ from }}
            className="font-semibold text-ink underline-offset-4 hover:underline"
          >
            Login
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {FIELDS.map(({ name, label, Icon, type }) => (
          <div key={name}>
            <div className="relative">
              <label htmlFor={`signup-${name}`} className="sr-only">
                {label}
              </label>
              <Icon
                size={16}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
              />
              <input
                id={`signup-${name}`}
                required
                type={type}
                name={name}
                autoComplete={
                  name === "email"
                    ? "email"
                    : name === "name"
                      ? "name"
                      : name === "phone"
                        ? "tel"
                        : "street-address"
                }
                placeholder={label}
                aria-invalid={Boolean(fieldErrors[name])}
                value={formData[name]}
                onChange={(e) => {
                  setFormData((p) => ({ ...p, [name]: e.target.value }));
                  setFieldErrors((p) => ({ ...p, [name]: "" }));
                }}
                className={`${field} ${
                  fieldErrors[name] ? "border-red-400" : "border-line"
                }`}
              />
            </div>
            {fieldErrors[name] ? (
              <p className="mt-1 pl-1 text-xs text-red-600">{fieldErrors[name]}</p>
            ) : null}
          </div>
        ))}

        <div>
          <div className="relative">
            <label htmlFor="signup-password" className="sr-only">
              Password
            </label>
            <Lock
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
            />
            <input
              id="signup-password"
              required
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              placeholder="Password"
              aria-invalid={Boolean(fieldErrors.password)}
              value={formData.password}
              onChange={(e) => {
                setFormData((p) => ({ ...p, password: e.target.value }));
                setFieldErrors((p) => ({ ...p, password: "" }));
              }}
              className={`${field} pr-12 ${
                fieldErrors.password ? "border-red-400" : "border-line"
              }`}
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
          {fieldErrors.password ? (
            <p className="mt-1 pl-1 text-xs text-red-600">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        {error ? (
          <p className="rounded-xl bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="mt-2 w-full" disabled={loading}>
          {loading ? "Creating account…" : "Create account"}
          {!loading ? <ArrowRight size={16} /> : null}
        </Button>
      </form>
    </AuthShell>
  );
}

export default Signup;
