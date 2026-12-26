import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  RESET_ON_CITY,
  RESET_ON_COUNTRY,
  RESET_ON_STATE,
  applyLocationChange,
  composeAddress,
  mapCities,
  mapStates,
  toLocationOptions,
} from "../src/lib/locations.js";

describe("mapStates", () => {
  it("maps the states payload to sorted, unique names", () => {
    const payload = {
      error: false,
      data: {
        states: [
          { name: "Maharashtra", state_code: "MH" },
          { name: "Goa", state_code: "GA" },
          { name: "Maharashtra", state_code: "MH" },
        ],
      },
    };
    assert.deepEqual(mapStates(payload), ["Goa", "Maharashtra"]);
  });

  it("handles plain string states and trims blanks", () => {
    assert.deepEqual(mapStates({ data: { states: ["B", " A ", ""] } }), [
      "A",
      "B",
    ]);
  });

  it("returns an empty list for an unexpected payload", () => {
    assert.deepEqual(mapStates(null), []);
    assert.deepEqual(mapStates({ data: {} }), []);
  });
});

describe("mapCities", () => {
  it("maps and de-duplicates city names", () => {
    const payload = { data: ["Pune", "Mumbai", "Pune", "  "] };
    assert.deepEqual(mapCities(payload), ["Mumbai", "Pune"]);
  });

  it("returns an empty list when cities are missing", () => {
    assert.deepEqual(mapCities({ data: null }), []);
  });
});

describe("toLocationOptions", () => {
  it("shapes names as selectable options", () => {
    assert.deepEqual(toLocationOptions(["Goa", "Punjab"]), [
      { value: "Goa", label: "Goa" },
      { value: "Punjab", label: "Punjab" },
    ]);
  });
});

describe("applyLocationChange", () => {
  it("resets every dependent field when the country changes", () => {
    assert.deepEqual(applyLocationChange("country", "US"), {
      country: "US",
      ...RESET_ON_COUNTRY,
    });
  });

  it("resets city, area and landmark when the state changes", () => {
    assert.deepEqual(applyLocationChange("state", "Goa"), {
      state: "Goa",
      ...RESET_ON_STATE,
    });
  });

  it("resets area and landmark when the city changes", () => {
    assert.deepEqual(applyLocationChange("city", "Panaji"), {
      city: "Panaji",
      ...RESET_ON_CITY,
    });
  });

  it("leaves other fields untouched", () => {
    assert.deepEqual(applyLocationChange("area", "Panjim"), {
      area: "Panjim",
    });
    assert.deepEqual(applyLocationChange("landmark", "Near market"), {
      landmark: "Near market",
    });
  });

  it("clears child fields so stale values never survive", () => {
    const patch = applyLocationChange("country", "IN");
    for (const key of ["state", "city", "area", "landmark", "zip"]) {
      assert.equal(patch[key], "");
    }
  });
});

describe("composeAddress", () => {
  it("joins the street, area and landmark into one line", () => {
    assert.equal(
      composeAddress({
        address: "12 MG Road",
        area: "Koregaon Park",
        landmark: "Near the park",
      }),
      "12 MG Road, Koregaon Park, Near the park",
    );
  });

  it("skips empty parts and trims whitespace", () => {
    assert.equal(
      composeAddress({ address: "  12 MG Road  ", area: "", landmark: " " }),
      "12 MG Road",
    );
  });

  it("returns an empty string when nothing is supplied", () => {
    assert.equal(composeAddress({}), "");
    assert.equal(composeAddress(), "");
  });
});
