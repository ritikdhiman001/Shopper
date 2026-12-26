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
  COLLAPSE_CONTENT_CLASS,
  COLLAPSE_WRAPPER_CLASS,
  DROPDOWN_MENU_DANGER_CLASS,
  DROPDOWN_MENU_ITEM_CLASS,
  DROPDOWN_PANEL_BASE,
  DROPDOWN_TRIGGER_CLASS,
  collapseRowsClass,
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

describe("dropdown trigger", () => {
  it("keeps one border colour and shows focus as a ring", () => {
    assert.match(DROPDOWN_TRIGGER_CLASS, /border border-line/);
    assert.doesNotMatch(DROPDOWN_TRIGGER_CLASS, /focus:border-/);
    assert.match(DROPDOWN_TRIGGER_CLASS, /focus-visible:ring-2/);
  });

  it("respects reduced motion", () => {
    assert.match(DROPDOWN_TRIGGER_CLASS, /motion-reduce:transition-none/);
  });
});

describe("menu rows", () => {
  it("smooths the hover of a row", () => {
    assert.match(DROPDOWN_MENU_ITEM_CLASS, /hover:bg-mist/);
    assert.match(
      DROPDOWN_MENU_ITEM_CLASS,
      /transition-\[background-color,color\]/,
    );
  });

  it("gives the destructive row its own treatment", () => {
    assert.match(DROPDOWN_MENU_DANGER_CLASS, /text-red-600/);
    assert.match(DROPDOWN_MENU_DANGER_CLASS, /hover:bg-red-500\/10/);
  });
});

describe("collapsible regions", () => {
  it("grows and shrinks the rows smoothly", () => {
    assert.equal(collapseRowsClass(true), "grid-rows-[1fr]");
    assert.equal(collapseRowsClass(false), "grid-rows-[0fr]");
    assert.match(COLLAPSE_WRAPPER_CLASS, /transition-\[grid-template-rows\]/);
    assert.match(COLLAPSE_CONTENT_CLASS, /overflow-hidden/);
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
