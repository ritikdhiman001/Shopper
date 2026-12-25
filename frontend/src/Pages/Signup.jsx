import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Home, Lock, Mail, Phone, User } from "lucide-react";
import { toast } from "react-hot-toast";
import { register } from "../lib/api";
import { Button } from "../Components/UI/Primitives";
import { AuthShell } from "./Login";

const field =
  "h-12 w-full rounded-2xl border border-line bg-white pl-11 pr-4 text-sm outline-none transition-colors focus:border-ink";

const FIELDS = [
  { name: "name", label: "Full name", Icon: User, type: "text" },
  { name: "email", label: "Email address", Icon: Mail, type: "email" },
  { name: "phone", label: "Phone number", Icon: Phone, type: "tel" },
  { name: "address", label: "Address", Icon: Home, type: "text" },
];

function Signup() {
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
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await register(formData);
      toast.success(res.message || "Account created");
      navigate("/login");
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
          <Link to="/login" className="font-semibold text-ink underline-offset-4 hover:underline">
            Login
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {FIELDS.map(({ name, label, Icon, type }) => (
          <div key={name} className="relative">
            <Icon
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400"
            />
            <input
              required
              type={type}
              name={name}
              placeholder={label}
              value={formData[name]}
              onChange={(e) =>
                setFormData((p) => ({ ...p, [name]: e.target.value }))
              }
              className={field}
            />
          </div>
        ))}

        <div className="relative">
          <Lock
            size={16}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400"
          />
          <input
            required
            type={showPassword ? "text" : "password"}
            name="password"
            placeholder="Password"
            value={formData.password}
            onChange={(e) =>
              setFormData((p) => ({ ...p, password: e.target.value }))
            }
            className={`${field} pr-12`}
          />
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 transition-colors hover:text-ink"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {error ? (
          <p className="rounded-xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-600">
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
