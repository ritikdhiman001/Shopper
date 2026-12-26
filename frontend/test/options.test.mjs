/**
 * Tests for the dropdown option helpers.
 *
 * A dropdown is fed from several places — a bundled list, a live location
 * service, an API response — and any of them may contain a missing or null
 * entry. Reading `option.label` on such an entry used to throw and take the
 * page down, so the list is normalised first.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { fallbackLabel, normaliseOptions } from "../src/lib/options.js";

describe("dropdown options", () => {
  it("keeps well-formed options untouched", () => {
    const options = [{ value: "IN", label: "India" }];
    assert.deepEqual(normaliseOptions(options), options);
  });

  it("drops entries that are null or not objects", () => {
    const options = normaliseOptions([null, undefined, "IN", 42, { value: "US" }]);
    assert.equal(options.length, 1);
    assert.equal(options[0].value, "US");
  });

  it("gives every option a usable label", () => {
    const options = normaliseOptions([{ value: "IN" }, { value: "US", label: null }]);
    assert.equal(options[0].label, "IN");
    assert.equal(options[1].label, "US");
  });

  it("drops options that carry no value and no label", () => {
    assert.deepEqual(normaliseOptions([{}, { value: "", label: "" }]), []);
  });

  it("handles a missing list", () => {
    assert.deepEqual(normaliseOptions(null), []);
    assert.deepEqual(normaliseOptions(undefined), []);
    assert.deepEqual(normaliseOptions({}), []);
  });

  it("falls back to the raw value as the label", () => {
    assert.equal(fallbackLabel("Karnataka"), "Karnataka");
    assert.equal(fallbackLabel(null), "");
    assert.equal(fallbackLabel(undefined), "");
    assert.equal(fallbackLabel(""), "");
  });
});
