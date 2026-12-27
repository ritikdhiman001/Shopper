import { FIELD_FOCUS_RING } from "../lib/fieldStyles";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Home, Lock, Mail, User } from "lucide-react";
import { toast } from "react-hot-toast";
import { register } from "../lib/api";
import { Button } from "../Components/UI/Primitives";
import PhoneInput from "../Components/UI/PhoneInput";
import {
  validateName,
  validateEmail,
  validateAddress,
  validatePhoneE164,
} from "../lib/validation";
import { AuthShell } from "../Components/Auth/AuthShell";
import { AuthField } from "../Components/Auth/AuthField";
import { usePageMeta } from "../hooks/usePageMeta";

const FIELDS = [
  {
    name: "name",
    label: "Full name",
    Icon: User,
    type: "text",
    autoComplete: "name",
    placeholder: "e.g. Aarav Sharma",
  },
  {
    name: "email",
    label: "Email address",
    Icon: Mail,
    type: "email",
    autoComplete: "email",
    placeholder: "you@example.com",
  },
  {
    name: "address",
    label: "Address",
    Icon: Home,
    type: "text",
    autoComplete: "street-address",
    placeholder: "House no., street, area",
  },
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
    const nameError = validateName(formData.name);
    if (nameError) next.name = nameError;
    const emailError = validateEmail(formData.email);
    if (emailError) next.email = emailError;
    const phoneError = validatePhoneE164(formData.phone);
    if (phoneError) next.phone = phoneError;
    const addressError = validateAddress(formData.address);
    if (addressError) next.address = addressError;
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
<<<<<<< HEAD
      const res = await axios.post(
        import.meta.env.VITE_API_URL + "/register",
        formData,
      );
      toast.success(res.data.message || "Registration Successful!");
      navigate("/login");
    } catch (error) {
      const errorMsg = error.response?.data?.message || error.message;
      toast.error(errorMsg);
=======
      const res = await register({
        ...formData,
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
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
>>>>>>> 6ac5c0d8a112fb005a62e3e151260f0f78067261
    } finally {
      setLoading(false);
    }
  };

  const setValue = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const renderField = ({ name, label, Icon, type, autoComplete, placeholder }) => (
    <AuthField
      key={name}
      id={`signup-${name}`}
      label={label}
      Icon={Icon}
      type={type}
      name={name}
      required
      autoComplete={autoComplete}
      placeholder={placeholder}
      value={formData[name]}
      onChange={(e) => setValue(name, e.target.value)}
      error={fieldErrors[name]}
    />
  );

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
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {renderField(FIELDS[0])}
        {renderField(FIELDS[1])}

        <PhoneInput
          id="signup-phone"
          label="Phone number"
          value={formData.phone}
          onChange={(next) => setValue("phone", next)}
          error={fieldErrors.phone}
          required
          hint="Select your country and enter your number."
          autoComplete="tel"
        />

        {renderField(FIELDS[2])}

        <AuthField
          id="signup-password"
          label="Password"
          Icon={Lock}
          type={showPassword ? "text" : "password"}
          name="password"
          required
          autoComplete="new-password"
          placeholder="At least 6 characters"
          value={formData.password}
          onChange={(e) => setValue("password", e.target.value)}
          error={fieldErrors.password}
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
          {loading ? "Creating account…" : "Create account"}
          {!loading ? <ArrowRight size={16} /> : null}
        </Button>
      </form>
    </AuthShell>
  );
}

export default Signup;
