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
  EMPTY_ADDRESS,
  formatAddressLine,
  isProfileDirty,
  memberSince,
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
