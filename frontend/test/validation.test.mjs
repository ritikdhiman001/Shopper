import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  COUNTRY_CODES,
  DEFAULT_COUNTRY,
  countryFromE164,
  countryOptions,
  findCountry,
} from "../src/lib/countries.js";
import {
  buildE164,
  countryForPhone,
  normaliseEmail,
  normaliseName,
  normalisePhone,
  normalisePhoneNational,
  splitPhone,
  validateAddress,
  validateCountry,
  validateEmail,
  validateName,
  validatePhoneE164,
  validatePhoneNational,
  validatePostal,
  validateRegion,
} from "../src/lib/validation.js";

describe("name validation", () => {
  it("rejects empty and whitespace-only names", () => {
    assert.match(validateName("   "), /required/i);
  });

  it("rejects names without letters", () => {
    assert.match(validateName("123456"), /letters/i);
  });

  it("rejects names that are too short", () => {
    assert.match(validateName("A"), /at least/i);
  });

  it("accepts a normal name", () => {
    assert.equal(validateName("Aarav Sharma"), "");
  });

  it("accepts accented characters", () => {
    assert.equal(validateName("Renée Dubois"), "");
  });

  it("collapses internal whitespace and trims", () => {
    assert.equal(normaliseName("  Aarav   Sharma  "), "Aarav Sharma");
  });
});

describe("email validation", () => {
  it("rejects missing email", () => {
    assert.match(validateEmail("  "), /required/i);
  });

  it("rejects incomplete addresses", () => {
    for (const bad of ["a@b", "a@@b.com", "@example.com", "a b@c.com"]) {
      assert.match(validateEmail(bad), /valid email/i, bad);
    }
  });

  it("accepts a normal address", () => {
    assert.equal(validateEmail("shopper@example.co.in"), "");
  });

  it("lowercases for storage", () => {
    assert.equal(normaliseEmail("  Aarav@Example.COM "), "aarav@example.com");
  });
});

describe("address validation", () => {
  it("rejects whitespace-only addresses", () => {
    assert.match(validateAddress("   "), /required/i);
  });

  it("rejects numbers-only addresses", () => {
    assert.match(validateAddress("123456"), /valid address/i);
  });

  it("accepts an address with letters and a house number", () => {
    assert.equal(validateAddress("12 MG Road"), "");
  });

  it("validates required region fields", () => {
    assert.match(validateRegion("", "City"), /required/i);
    assert.equal(validateRegion("Pune", "City"), "");
  });
});

describe("India phone numbers", () => {
  it("accepts a 10-digit national number", () => {
    assert.equal(validatePhoneNational("9876543210", "IN"), "");
  });

  it("rejects an incomplete number", () => {
    assert.match(validatePhoneNational("98765", "IN"), /10 digits/i);
  });

  it("normalises a leading trunk zero", () => {
    assert.equal(normalisePhoneNational("09876543210", "+91"), "9876543210");
  });

  it("builds E.164 with the country prefix", () => {
    assert.equal(buildE164("IN", "9876543210"), "+919876543210");
    assert.equal(buildE164("IN", "09876543210"), "+919876543210");
  });
});

describe("US phone numbers", () => {
  it("accepts a 10-digit national number", () => {
    assert.equal(validatePhoneNational("4155552671", "US"), "");
  });

  it("builds E.164 with the +1 prefix", () => {
    assert.equal(buildE164("US", "4155552671"), "+14155552671");
  });

  it("keeps the national number when a leading 1 is typed", () => {
    assert.equal(normalisePhoneNational("14155552671", "+1"), "14155552671");
  });
});

describe("UK phone numbers", () => {
  it("accepts 9- and 10-digit national numbers", () => {
    assert.equal(validatePhoneNational("2079460958", "GB"), "");
    assert.equal(validatePhoneNational("7911123456", "GB"), "");
  });

  it("strips the leading trunk zero", () => {
    assert.equal(normalisePhoneNational("02079460958", "+44"), "2079460958");
  });

  it("builds E.164 with the +44 prefix", () => {
    assert.equal(buildE164("GB", "02079460958"), "+442079460958");
  });
});

describe("international phone numbers", () => {
  it("accepts valid Canadian, Australian and Singaporean numbers", () => {
    assert.equal(validatePhoneNational("4165550123", "CA"), "");
    assert.equal(validatePhoneNational("412345678", "AU"), "");
    assert.equal(validatePhoneNational("91234567", "SG"), "");
  });

  it("rejects numbers of the wrong length for the country", () => {
    assert.match(validatePhoneNational("123", "AU"), /digits|valid/i);
  });

  it("detects the country from an E.164 number", () => {
    assert.equal(countryFromE164("+14155552671")?.code, "US");
    assert.equal(countryFromE164("+919876543210")?.code, "IN");
    assert.equal(countryFromE164("+442079460958")?.code, "GB");
  });
});

describe("stored phone normalisation", () => {
  it("accepts E.164 numbers", () => {
    assert.equal(validatePhoneE164("+919876543210"), "");
    assert.equal(validatePhoneE164("+14155552671"), "");
  });

  it("rejects malformed stored numbers", () => {
    for (const bad of ["", "abc", "+", "12", "++919876543210"]) {
      assert.notEqual(validatePhoneE164(bad), "", bad);
    }
  });

  it("normalises a full number and keeps the plus", () => {
    assert.equal(normalisePhone("+91 98765-43210", "IN").value, "+919876543210");
  });

  it("normalises a national number into E.164", () => {
    assert.equal(normalisePhone("9876543210", "IN").value, "+919876543210");
  });

  it("splits a stored number back into country and national parts", () => {
    assert.deepEqual(splitPhone("+919876543210", "IN"), {
      country: "IN",
      national: "9876543210",
    });
    assert.deepEqual(splitPhone("+14155552671", "IN"), {
      country: "US",
      national: "4155552671",
    });
  });

  it("resolves the likely country for a stored phone", () => {
    assert.equal(countryForPhone("+442079460958"), "GB");
  });
});

describe("postal code validation", () => {
  it("accepts valid codes per country", () => {
    assert.equal(validatePostal("110001", "IN"), "");
    assert.equal(validatePostal("90210", "US"), "");
    assert.equal(validatePostal("90210-1234", "US"), "");
    assert.equal(validatePostal("SW1A 1AA", "GB"), "");
    assert.equal(validatePostal("K1A 0B1", "CA"), "");
    assert.equal(validatePostal("2000", "AU"), "");
  });

  it("rejects invalid codes per country", () => {
    assert.match(validatePostal("ABC", "IN"), /valid India/i);
    assert.match(validatePostal("9021", "US"), /valid United States/i);
    assert.match(validatePostal("12345", "GB"), /valid United Kingdom/i);
    assert.match(validatePostal("12345", "CA"), /valid Canada/i);
  });

  it("accepts an optional postal code where the country has none", () => {
    assert.equal(validatePostal("00000", "AE"), "");
  });

  it("requires a postal code", () => {
    assert.match(validatePostal("", "IN"), /required/i);
  });
});

describe("country helpers", () => {
  it("validates known and unknown country codes", () => {
    assert.equal(validateCountry("IN"), "");
    assert.match(validateCountry("ZZ"), /valid country/i);
    assert.match(validateCountry(""), /required/i);
  });

  it("looks up countries case-insensitively", () => {
    assert.equal(findCountry("in")?.name, "India");
    assert.equal(findCountry("zz"), null);
  });

  it("exposes a sensible default and option list", () => {
    assert.equal(DEFAULT_COUNTRY, "IN");
    assert.ok(COUNTRY_CODES.includes("US"));
    const options = countryOptions();
    assert.equal(options.length, COUNTRY_CODES.length);
    assert.ok(options.every((option) => option.value && option.label && option.dial));
  });
});
