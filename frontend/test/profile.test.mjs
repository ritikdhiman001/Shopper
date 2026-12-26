/**
 * Tests for the profile page helpers.
 *
 * These are the pure rules the profile forms rely on before talking to the
 * API. They mirror the server-side rules in `backend/src/lib/profile.js`.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  addressToForm,
  addressToPayload,
  accountSummary,
  asRecord,
  asRecordList,
  EMPTY_ADDRESS,
  formatAddressLine,
  isProfileDirty,
  memberSince,
  normaliseProfileResponse,
  profileInitials,
  validateAddressForm,
  validatePasswordForm,
  validateProfileForm,
} from "../src/lib/profile.js";

const validAddress = {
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
};

describe("profile form validation", () => {
  it("accepts a complete profile", () => {
    const errors = validateProfileForm({
      name: "Aarav Sharma",
      email: "aarav@example.com",
      phone: "+919876543210",
    });
    assert.deepEqual(errors, {});
  });

  it("rejects a missing name, a bad email and a bad phone", () => {
    const errors = validateProfileForm({ name: "", email: "nope", phone: "12" });
    assert.ok(errors.name);
    assert.ok(errors.email);
    assert.ok(errors.phone);
  });

  it("detects unsaved changes", () => {
    const profile = { name: "Aarav", email: "a@example.com", phone: "+919876543210" };
    assert.equal(isProfileDirty(profile, profile), false);
    assert.equal(
      isProfileDirty({ ...profile, name: "Aarav Sharma" }, profile),
      true,
    );
  });
});

describe("password form validation", () => {
  it("requires the current password, a new password and a match", () => {
    const errors = validatePasswordForm({
      currentPassword: "",
      newPassword: "secret",
      confirmPassword: "other",
    });
    assert.ok(errors.currentPassword);
    assert.equal(errors.newPassword, undefined);
    assert.ok(errors.confirmPassword);
  });

  it("rejects a too-short new password and a reused one", () => {
    const short = validatePasswordForm({
      currentPassword: "old-one",
      newPassword: "123",
      confirmPassword: "123",
    });
    assert.ok(short.newPassword);

    const same = validatePasswordForm({
      currentPassword: "old-one",
      newPassword: "old-one",
      confirmPassword: "old-one",
    });
    assert.ok(same.newPassword);
  });
});

describe("address form validation", () => {
  it("accepts a complete address", () => {
    assert.deepEqual(validateAddressForm(validAddress), {});
  });

  it("rejects a postal code that is wrong for the country", () => {
    const errors = validateAddressForm({ ...validAddress, zip: "ABC" });
    assert.match(errors.zip, /postal/i);
  });

  it("requires the recipient, street, city and state", () => {
    const errors = validateAddressForm({
      ...validAddress,
      name: "",
      address: "",
      city: "",
      state: "",
    });
    assert.ok(errors.name);
    assert.ok(errors.address);
    assert.ok(errors.city);
    assert.ok(errors.state);
  });

  it("rejects an unknown country", () => {
    const errors = validateAddressForm({ ...validAddress, country: "ZZ" });
    assert.ok(errors.country);
  });
});

describe("address mapping", () => {
  it("turns a saved address into a form with the default country", () => {
    const form = addressToForm({ name: "Aarav", isDefault: true });
    assert.equal(form.name, "Aarav");
    assert.equal(form.label, "Home");
    assert.equal(form.country, EMPTY_ADDRESS.country);
    assert.equal(form.isDefault, true);
  });

  it("only sends the fields the API accepts", () => {
    const payload = addressToPayload(validAddress);
    assert.deepEqual(Object.keys(payload).sort(), [
      "address",
      "area",
      "city",
      "country",
      "label",
      "landmark",
      "name",
      "phone",
      "state",
      "zip",
    ]);
    assert.equal(payload.country, "IN");
  });

  it("joins the parts of an address into one line", () => {
    assert.equal(
      formatAddressLine(validAddress),
      "12 MG Road, Indiranagar, Near Metro, Bengaluru, Karnataka, 560001",
    );
  });
});

describe("null-safe profile data", () => {
  it("builds a blank form from a null address", () => {
    // The address modal is mounted before any address exists, so it is handed
    // a null address. Reading its label must not throw.
    const form = addressToForm(null);
    assert.equal(form.label, "Home");
    assert.equal(form.country, EMPTY_ADDRESS.country);
    assert.equal(form.isDefault, false);
  });

  it("builds a blank form from an undefined address", () => {
    assert.equal(addressToForm(undefined).label, "Home");
  });

  it("fills in the fields a partial address is missing", () => {
    const form = addressToForm({ name: "Aarav", city: "Bengaluru" });
    assert.equal(form.label, "Home");
    assert.equal(form.address, "");
    assert.equal(form.state, "");
    assert.equal(form.area, "");
    assert.equal(form.landmark, "");
    assert.equal(form.zip, "");
    assert.equal(form.country, EMPTY_ADDRESS.country);
    assert.equal(form.name, "Aarav");
    assert.equal(form.city, "Bengaluru");
  });

  it("never throws on a null form or profile", () => {
    assert.deepEqual(validateAddressForm(null), validateAddressForm({}));
    assert.deepEqual(validateProfileForm(null), validateProfileForm({}));
    assert.ok(validatePasswordForm(null).currentPassword);
    assert.equal(isProfileDirty(null, null), false);
    assert.equal(formatAddressLine(null), "");
    assert.equal(accountSummary(null).length, 4);
  });

  it("builds a payload from a null form", () => {
    const payload = addressToPayload(null);
    assert.equal(payload.label, "Home");
    assert.equal(payload.country, EMPTY_ADDRESS.country);
    assert.equal(payload.name, "");
  });

  it("normalises anything into a plain object", () => {
    assert.deepEqual(asRecord(null), {});
    assert.deepEqual(asRecord(undefined), {});
    assert.deepEqual(asRecord("nope"), {});
    assert.deepEqual(asRecord([1, 2]), {});
    assert.deepEqual(asRecord({ a: 1 }), { a: 1 });
  });

  it("drops unusable entries from an address list", () => {
    assert.deepEqual(asRecordList(null), []);
    assert.deepEqual(asRecordList(undefined), []);
    assert.deepEqual(asRecordList([null, "x", { id: "a" }]), [{ id: "a" }]);
  });

  it("keeps the initials and dates safe for an empty profile", () => {
    assert.equal(profileInitials(null), "?");
    assert.equal(profileInitials(undefined), "?");
    assert.equal(memberSince(null), "");
  });
});

describe("profile response", () => {
  it("normalises a complete response", () => {
    const result = normaliseProfileResponse({
      profile: { id: "u1", name: "Aarav" },
      addresses: [{ id: "a1" }],
    });
    assert.equal(result.profile.id, "u1");
    assert.equal(result.addresses.length, 1);
  });

  it("falls back to an empty profile and address list", () => {
    const result = normaliseProfileResponse(null);
    assert.deepEqual(result.profile, {});
    assert.deepEqual(result.addresses, []);
  });

  it("drops null entries from the address list", () => {
    const result = normaliseProfileResponse({
      profile: { id: "u1" },
      addresses: [null, { id: "a1" }, undefined],
    });
    assert.equal(result.addresses.length, 1);
    assert.equal(result.addresses[0].id, "a1");
  });
});

describe("profile presentation", () => {
  it("builds initials from a name", () => {
    assert.equal(profileInitials("Aarav Sharma"), "AS");
    assert.equal(profileInitials(""), "?");
  });

  it("formats the member-since month", () => {
    assert.match(memberSince("2024-03-18T00:00:00.000Z"), /2024/);
    assert.equal(memberSince(""), "");
  });

  it("exposes the read-only account fields", () => {
    const summary = accountSummary({
      id: "user-1",
      role: "USER",
      createdAt: "2024-03-18T00:00:00.000Z",
    });
    assert.equal(summary[0].value, "user-1");
    assert.equal(summary[1].value, "Customer");
    assert.equal(summary.length, 4);
  });
});
