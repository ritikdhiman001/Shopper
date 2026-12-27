/**
 * Runtime harness: renders the real Profile components with realistic and
 * malformed API data to prove the page no longer crashes.
 */
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";

import ShopContextProvider from "../../src/Context/ShopContext";
import Profile from "../../src/Pages/Profile";
import ProfileHeader from "../../src/Components/Profile/ProfileHeader";
import PersonalInfo from "../../src/Components/Profile/PersonalInfo";
import AddressBook from "../../src/Components/Profile/AddressBook";
import AddressFormModal from "../../src/Components/Profile/AddressFormModal";
import AccountDetails from "../../src/Components/Profile/AccountDetails";
import SecurityPanel from "../../src/Components/Profile/SecurityPanel";
import SearchableSelect from "../../src/Components/UI/SearchableSelect";
import AddressFields from "../../src/Components/UI/AddressFields";
import PhoneInput from "../../src/Components/UI/PhoneInput";
import CountrySelect from "../../src/Components/UI/CountrySelect";
import Select from "../../src/Components/UI/Select";
import { normaliseProfileResponse } from "../../src/lib/profile";

const results = [];

const scenario = (name, fn) => {
  try {
    const html = fn();
    results.push({ name, ok: true, length: html.length });
  } catch (error) {
    results.push({
      name,
      ok: false,
      error: `${error.constructor.name}: ${error.message}`,
    });
  }
};

const wrap = (node) => renderToString(<MemoryRouter>{node}</MemoryRouter>);

// --- A shopper with a complete profile and saved addresses -----------------
const fullProfile = {
  id: "user-1",
  name: "Aarav Sharma",
  email: "aarav@example.com",
  phone: "+919876543210",
  role: "USER",
  avatarUrl: "https://res.cloudinary.com/demo/image/upload/avatar.png",
  createdAt: "2024-03-18T00:00:00.000Z",
  updatedAt: "2025-01-02T00:00:00.000Z",
};

const fullAddress = {
  id: "addr-1",
  label: "Home",
  name: "Aarav Sharma",
  phone: "+919876543210",
  address: "12 MG Road",
  country: "IN",
  state: "Karnataka",
  city: "Bengaluru",
  area: "Indiranagar",
  landmark: "Near Metro",
  zip: "560001",
  isDefault: true,
};

scenario("ProfileHeader — complete profile", () =>
  wrap(<ProfileHeader profile={fullProfile} onUpdated={() => {}} />),
);

scenario("ProfileHeader — profile with missing fields", () =>
  wrap(<ProfileHeader profile={{ id: "u", name: "" }} onUpdated={() => {}} />),
);

scenario("ProfileHeader — null profile", () =>
  wrap(<ProfileHeader profile={null} onUpdated={() => {}} />),
);

scenario("PersonalInfo — complete profile", () =>
  wrap(<PersonalInfo profile={fullProfile} onSave={() => {}} />),
);

scenario("PersonalInfo — incomplete profile (no phone)", () =>
  wrap(<PersonalInfo profile={{ name: "Aarav", email: "" }} onSave={() => {}} />),
);

scenario("PersonalInfo — null profile", () =>
  wrap(<PersonalInfo profile={null} onSave={() => {}} />),
);

scenario("AddressBook — one saved address", () =>
  wrap(<AddressBook addresses={[fullAddress]} onAdd={() => {}} />),
);

scenario("AddressBook — empty list", () =>
  wrap(<AddressBook addresses={[]} onAdd={() => {}} />),
);

scenario("AddressBook — list containing null and partial entries", () =>
  wrap(
    <AddressBook
      addresses={[null, {}, { id: "a2", label: null, country: "ZZ" }]}
      onAdd={() => {}}
    />,
  ),
);

scenario("AddressBook — null list", () =>
  wrap(<AddressBook addresses={null} onAdd={() => {}} />),
);

scenario("AddressFormModal — adding (address is null)", () =>
  wrap(
    <AddressFormModal
      open
      address={null}
      onClose={() => {}}
      onSubmit={() => {}}
    />,
  ),
);

// The profile page always mounts the address modal, closed, with a null
// address. That is the exact state that used to crash on load.
scenario("AddressFormModal — closed with a null address", () =>
  wrap(
    <AddressFormModal
      open={false}
      address={null}
      onClose={() => {}}
      onSubmit={() => {}}
    />,
  ),
);

scenario("AddressFormModal — editing a complete address", () =>
  wrap(
    <AddressFormModal
      open
      address={fullAddress}
      onClose={() => {}}
      onSubmit={() => {}}
    />,
  ),
);

scenario("AddressFormModal — editing an address with missing fields", () =>
  wrap(
    <AddressFormModal
      open
      address={{ id: "a3" }}
      onClose={() => {}}
      onSubmit={() => {}}
    />,
  ),
);

scenario("AccountDetails — complete profile", () =>
  wrap(<AccountDetails profile={fullProfile} onLogout={() => {}} />),
);

scenario("AccountDetails — null profile", () =>
  wrap(<AccountDetails profile={null} onLogout={() => {}} />),
);

scenario("SecurityPanel — renders", () =>
  wrap(<SecurityPanel onChange={() => {}} />),
);

scenario("SearchableSelect — options containing nulls", () =>
  wrap(
    <SearchableSelect
      id="s1"
      options={[null, { value: "IN", label: "India" }, undefined, { value: "US" }]}
      value="IN"
    />,
  ),
);

scenario("SearchableSelect — null value and null options", () =>
  wrap(<SearchableSelect id="s2" options={null} value={null} />),
);

scenario("SearchableSelect — value that is not in the options", () =>
  wrap(
    <SearchableSelect id="s3" options={[]} value="Karnataka" />,
  ),
);

scenario("AddressFields — null value", () =>
  wrap(<AddressFields value={null} onChange={() => {}} />),
);

scenario("AddressFields — partial value", () =>
  wrap(
    <AddressFields
      value={{ city: "Bengaluru" }}
      onChange={() => {}}
      fieldClass="h-11"
    />,
  ),
);

scenario("PhoneInput — null value", () =>
  wrap(<PhoneInput id="p1" value={null} onChange={() => {}} />),
);

scenario("CountrySelect — null value", () =>
  wrap(<CountrySelect id="c1" value={null} onChange={() => {}} />),
);

scenario("CountrySelect — unknown country code", () =>
  wrap(<CountrySelect id="c2" value="ZZ" onChange={() => {}} />),
);

scenario("Select — renders the selected option", () =>
  wrap(
    <Select
      id="s-1"
      name="category"
      options={[
        { value: "MEN", label: "Men" },
        { value: "WOMEN", label: "Women" },
      ]}
      value="WOMEN"
      onChange={() => {}}
    />,
  ),
);

scenario("Select — options containing nulls", () =>
  wrap(
    <Select
      id="s-2"
      options={[null, { value: "MEN", label: "Men" }, undefined, { value: "KIDS" }]}
      value="MEN"
      onChange={() => {}}
    />,
  ),
);

scenario("Select — null value and null options", () =>
  wrap(<Select id="s-3" options={null} value={null} onChange={() => {}} />),
);

scenario("Select — empty option list", () =>
  wrap(<Select id="s-4" options={[]} value="MEN" onChange={() => {}} />),
);

scenario("Select — disabled", () =>
  wrap(
    <Select
      id="s-5"
      options={[{ value: "MEN", label: "Men" }]}
      value="MEN"
      disabled
      onChange={() => {}}
    />,
  ),
);

// --- The whole profile page ------------------------------------------------

scenario("Profile page — initial render", () =>
  renderToString(
    <MemoryRouter>
      <ShopContextProvider>
        <Profile />
      </ShopContextProvider>
    </MemoryRouter>,
  ),
);

// Mirrors what the page does after `GET /api/profile` resolves: the response
// is normalised and the panels are rendered with the result.
scenario("Profile panels — rendered from a normalised API response", () => {
  const payload = {
    profile: {
      id: "user-1",
      name: "Aarav Sharma",
      email: "aarav@example.com",
      phone: "+919876543210",
      role: "USER",
      avatarUrl: null,
      createdAt: "2024-03-18T00:00:00.000Z",
    },
    addresses: [fullAddress, null],
  };
  const { profile, addresses } = normaliseProfileResponse(payload);
  return [
    wrap(<ProfileHeader profile={profile} onUpdated={() => {}} />),
    wrap(<PersonalInfo profile={profile} onSave={() => {}} />),
    wrap(<AddressBook addresses={addresses} onAdd={() => {}} />),
    wrap(<AccountDetails profile={profile} onLogout={() => {}} />),
  ].join("");
});

scenario("Profile panels — rendered from an empty API response", () => {
  const { profile, addresses } = normaliseProfileResponse(null);
  return [
    wrap(<ProfileHeader profile={profile} onUpdated={() => {}} />),
    wrap(<PersonalInfo profile={profile} onSave={() => {}} />),
    wrap(<AddressBook addresses={addresses} onAdd={() => {}} />),
    wrap(<AccountDetails profile={profile} onLogout={() => {}} />),
  ].join("");
});

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  ok   ${result.name} (${result.length} chars)`);
  } else {
    failed += 1;
    console.log(`  FAIL ${result.name} -> ${result.error}`);
  }
}

console.log(`\n${results.length - failed}/${results.length} scenarios rendered`);
if (failed) process.exit(1);
