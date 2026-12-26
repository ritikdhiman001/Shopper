/**
 * Tests for the shared dropdown and field styling helpers.
 *
 * Every dropdown in the shop — the searchable one, the plain one and the
 * native `<select>` replacements — is built from these helpers, so they are
 * the one place where the look of a menu is decided. The tests pin down the
 * three things the shop relies on: the panel opens and closes smoothly, the
 * focused option is marked the same way as the hovered one, and a field keeps
 * one border colour until validation fails.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DROPDOWN_PANEL_BASE,
  dropdownChevronState,
  dropdownOptionClass,
  dropdownPanelState,
} from "../src/lib/dropdownStyles.js";
import {
  FIELD_FOCUS_RING,
  fieldBorderTone,
} from "../src/lib/fieldStyles.js";

describe("dropdown panel states", () => {
  it("shows the panel when it is open", () => {
    const state = dropdownPanelState("open");
    assert.match(state, /opacity-100/);
    assert.match(state, /pointer-events-auto/);
    assert.doesNotMatch(state, /pointer-events-none/);
  });

  it("hides the panel while it is closing", () => {
    const state = dropdownPanelState("closed");
    assert.match(state, /opacity-0/);
    assert.match(state, /pointer-events-none/);
  });

  it("uses the same transition for both directions", () => {
    assert.match(DROPDOWN_PANEL_BASE, /transition-\[opacity,transform\]/);
    assert.match(DROPDOWN_PANEL_BASE, /motion-reduce:transition-none/);
  });
});

describe("dropdown chevron", () => {
  it("turns over when the menu is open", () => {
    assert.match(dropdownChevronState(true), /rotate-180/);
    assert.doesNotMatch(dropdownChevronState(false), /rotate-180/);
  });
});

describe("dropdown options", () => {
  it("marks the focused option", () => {
    assert.match(dropdownOptionClass(true), /bg-mist/);
  });

  it("smooths the hover of an option", () => {
    const className = dropdownOptionClass(false);
    assert.match(className, /hover:bg-mist/);
    assert.match(className, /transition-\[background-color,color,transform\]/);
  });

  it("respects reduced motion", () => {
    assert.match(dropdownOptionClass(false), /motion-reduce:transition-none/);
  });
});

describe("field styling", () => {
  it("keeps one border colour for a valid field", () => {
    assert.equal(fieldBorderTone(false), "border-line");
  });

  it("marks an invalid field with the error border", () => {
    assert.match(fieldBorderTone(true), /border-red-400/);
  });

  it("shows the focus as a ring rather than a border swap", () => {
    assert.match(FIELD_FOCUS_RING, /focus-visible:ring-2/);
    assert.match(FIELD_FOCUS_RING, /focus-visible:outline-none/);
  });
});
