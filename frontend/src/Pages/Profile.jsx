import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Heart,
  LayoutDashboard,
  Lock,
  MapPin,
  Package,
  Settings,
  User,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useShop } from "../Context/ShopState";
import {
  changeMyPassword,
  clearSession,
  createMyAddress,
  deleteMyAddress,
  getMyProfile,
  setDefaultMyAddress,
  updateMyAddress,
  updateMyProfile,
} from "../lib/api";
import { Button, Container, Skeleton, StatCard } from "../Components/UI/Primitives";
import ProfileHeader from "../Components/Profile/ProfileHeader";
import PersonalInfo from "../Components/Profile/PersonalInfo";
import AddressBook from "../Components/Profile/AddressBook";
import AddressFormModal from "../Components/Profile/AddressFormModal";
import SecurityPanel from "../Components/Profile/SecurityPanel";
import AccountDetails from "../Components/Profile/AccountDetails";
import OrdersPanel from "../Components/Profile/OrdersPanel";
import { usePageMeta } from "../hooks/usePageMeta";
import { asRecord, normaliseProfileResponse } from "../lib/profile";

/**
 * Keeps the cached session copy in step with the saved profile so the header
 * and the checkout prefill show the new name and email without a reload.
 */
const syncStoredUser = (profile) => {
  try {
    const raw = localStorage.getItem("user");
    const stored = raw ? JSON.parse(raw) : null;
    if (!stored) return;
    localStorage.setItem(
      "user",
      JSON.stringify({
        ...stored,
        name: profile.name ?? stored.name,
        email: profile.email ?? stored.email,
      }),
    );
    window.dispatchEvent(new Event("auth-change"));
  } catch {
    /* storage unavailable — the backend stays the source of truth */
  }
};

const SECTIONS = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "personal", label: "Personal info", Icon: User },
  { id: "addresses", label: "Addresses", Icon: MapPin },
  { id: "orders", label: "My orders", Icon: Package },
  { id: "security", label: "Password", Icon: Lock },
  { id: "account", label: "Account", Icon: Settings },
];

/**
 * The shopper's profile dashboard.
 *
 * Every panel reads the signed-in customer's own data from the backend — the
 * page never trusts the cached session copy for anything the server can
 * change. The sidebar becomes a scrollable tab bar on small screens.
 */
export default function Profile() {
  usePageMeta({
    title: "My profile",
    description:
      "Manage your Shopper profile, saved addresses, orders, wishlist and account security.",
  });
  const navigate = useNavigate();
  const { wishlist } = useShop();

  const [section, setSection] = useState("overview");
  const [profile, setProfile] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [addressModal, setAddressModal] = useState({ open: false, address: null });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getMyProfile();
      // The profile and the address list both come straight from the API, so
      // anything missing or malformed is normalised before it is rendered.
      const { profile: nextProfile, addresses: nextAddresses } =
        normaliseProfileResponse(res?.data);
      setProfile(nextProfile);
      setAddresses(nextAddresses);
    } catch (err) {
      setError(
        err?.message || "We could not load your profile. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveProfile = async (payload) => {
    try {
      const res = await updateMyProfile(payload);
      const updated = asRecord(res?.data);
      setProfile(updated);
      syncStoredUser(updated);
      toast.success("Profile updated");
      return updated;
    } catch (err) {
      toast.error(err?.message || "We could not save your profile.");
      throw err;
    }
  };

  const saveAvatar = (updated) => {
    if (updated) setProfile((prev) => ({ ...prev, ...asRecord(updated) }));
  };

  const savePassword = async (payload) => {
    try {
      await changeMyPassword(payload);
      toast.success("Password updated successfully");
    } catch (err) {
      toast.error(err?.message || "We could not update your password.");
      throw err;
    }
  };

  const openAddAddress = () => setAddressModal({ open: true, address: null });
  const openEditAddress = (address) =>
    setAddressModal({ open: true, address });
  const closeAddressModal = () => setAddressModal({ open: false, address: null });

  const submitAddress = async (payload, { isDefault }) => {
    const body = { ...payload, isDefault };
    try {
      if (addressModal.address) {
        await updateMyAddress(addressModal.address.id, body);
        toast.success("Address updated");
      } else {
        await createMyAddress(body);
        toast.success("Address added");
      }
      closeAddressModal();
      await load();
    } catch (err) {
      toast.error(err?.message || "We could not save that address.");
    }
  };

  const removeAddress = async (id) => {
    setBusyId(id);
    try {
      await deleteMyAddress(id);
      toast.success("Address removed");
      await load();
    } catch (err) {
      toast.error(err?.message || "We could not remove that address.");
    } finally {
      setBusyId("");
    }
  };

  const makeDefault = async (id) => {
    setBusyId(id);
    try {
      await setDefaultMyAddress(id);
      toast.success("Default shipping address updated");
      await load();
    } catch (err) {
      toast.error(err?.message || "We could not update your default address.");
    } finally {
      setBusyId("");
    }
  };

  const logout = () => {
    clearSession();
    toast.success("You have been logged out");
    navigate("/login");
  };

  const defaultAddress = useMemo(
    () => addresses.find((address) => address.isDefault) || null,
    [addresses],
  );

  if (loading) {
    return (
      <Container className="py-10 sm:py-14">
        <Skeleton className="h-48 w-full rounded-3xl" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[260px_1fr]">
          <Skeleton className="h-64 w-full rounded-3xl" />
          <Skeleton className="h-96 w-full rounded-3xl" />
        </div>
      </Container>
    );
  }

  if (error) {
    return (
      <Container className="py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-ink">
          We could not load your profile
        </h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Button className="mt-6" onClick={load}>
          Try again
        </Button>
      </Container>
    );
  }

  const activeLabel =
    SECTIONS.find((item) => item.id === section)?.label || "Overview";

  return (
    <Container className="py-8 sm:py-12">
      <ProfileHeader profile={profile} onUpdated={saveAvatar} />

      {/* Mobile navigation — a scrollable tab bar under the header. */}
      <nav
        aria-label="Profile sections"
        className="hide-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1 lg:hidden"
      >
        {SECTIONS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            aria-current={section === id ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
              section === id
                ? "border-ink bg-ink text-on-ink"
                : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-6 grid gap-6 lg:mt-10 lg:grid-cols-[260px_1fr] lg:items-start">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block">
          <nav
            aria-label="Profile sections"
            className="sticky top-28 rounded-3xl border border-line bg-surface p-2"
          >
            {SECTIONS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                aria-current={section === id ? "page" : undefined}
                className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold transition-colors ${
                  section === id
                    ? "bg-ink text-on-ink"
                    : "text-muted hover:bg-mist hover:text-ink"
                }`}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}

            <div className="mt-2 border-t border-line px-4 py-3">
              <p className="text-xs text-faint">
                Signed in as{" "}
                <span className="font-semibold text-muted">
                  {profile.email || "Signed in"}
                </span>
              </p>
            </div>
          </nav>
        </aside>

        <div className="min-w-0">
          <h2 className="sr-only">{activeLabel}</h2>

          {section === "overview" ? (
            <div className="grid gap-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard
                  label="Saved addresses"
                  value={addresses.length}
                  icon={<MapPin size={16} />}
                />
                <StatCard
                  label="Wishlist items"
                  value={wishlist.length}
                  icon={<Heart size={16} />}
                />
                <StatCard
                  label="Account type"
                  value={profile.role === "ADMIN" ? "Admin" : "Customer"}
                  icon={<User size={16} />}
                />
              </div>

              <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-ink">
                      Recent orders
                    </h3>
                    <p className="mt-1 text-sm text-muted">
                      Your latest purchases and their tracking status.
                    </p>
                  </div>
                  <Link to="/orders">
                    <Button variant="ghost" size="sm">
                      View all
                    </Button>
                  </Link>
                </div>
                <div className="mt-5">
                  <OrdersPanel limit={3} />
                </div>
              </section>

              {defaultAddress ? (
                <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
                  <h3 className="font-display text-lg font-semibold text-ink">
                    Default shipping address
                  </h3>
                  <p className="mt-2 text-sm text-muted">
                    {defaultAddress.name || "Recipient"} ·{" "}
                    {defaultAddress.phone || "No phone on file"}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {[
                      defaultAddress.address,
                      defaultAddress.city,
                      defaultAddress.zip,
                    ]
                      .filter(Boolean)
                      .join(", ") || "No address details saved"}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection("addresses")}
                    className="mt-4 text-sm font-semibold text-brand-text hover:underline"
                  >
                    Manage addresses
                  </button>
                </section>
              ) : null}
            </div>
          ) : null}

          {section === "personal" ? (
            <PersonalInfo profile={profile} onSave={saveProfile} />
          ) : null}

          {section === "addresses" ? (
            <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-ink">
                    Saved addresses
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Manage where your orders are delivered.
                  </p>
                </div>
                <Button onClick={openAddAddress}>Add address</Button>
              </div>

              <div className="mt-6">
                <AddressBook
                  addresses={addresses}
                  busyId={busyId}
                  onAdd={openAddAddress}
                  onEdit={openEditAddress}
                  onDelete={removeAddress}
                  onSetDefault={makeDefault}
                />
              </div>
            </section>
          ) : null}

          {section === "orders" ? (
            <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-ink">
                    My orders
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Your order history with live tracking links.
                  </p>
                </div>
                <Link to="/wishlist">
                  <Button variant="outline" size="sm">
                    <Heart size={14} /> Wishlist
                  </Button>
                </Link>
              </div>
              <div className="mt-5">
                <OrdersPanel limit={10} />
              </div>
            </section>
          ) : null}

          {section === "security" ? (
            <SecurityPanel onChange={savePassword} />
          ) : null}

          {section === "account" ? (
            <AccountDetails profile={profile} onLogout={logout} />
          ) : null}
        </div>
      </div>

      <AddressFormModal
        open={addressModal.open}
        address={addressModal.address}
        onClose={closeAddressModal}
        onSubmit={submitAddress}
      />
    </Container>
  );
}
