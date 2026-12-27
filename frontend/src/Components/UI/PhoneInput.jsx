import { useState } from "react";
import SearchableSelect from "./SearchableSelect.jsx";
import {
  countryOptions,
  findCountry,
  DEFAULT_COUNTRY,
} from "../../lib/countries.js";
import { fieldBorderTone, FIELD_FOCUS_RING } from "../../lib/fieldStyles.js";
import {
  buildE164,
  splitPhone,
  validatePhoneNational,
} from "../../lib/validation.js";

/**
 * Country-aware phone input. The dial code is chosen from a searchable list of
 * flags and the national number is normalised to E.164 for storage. Emits an
 * empty string while the number is incomplete or invalid so the parent form
 * cannot submit a half-typed number.
 */
export default function PhoneInput({
  id = "phone",
  value = "",
  onChange,
  defaultCountry = DEFAULT_COUNTRY,
  label = "Phone number",
  hint = "",
  error = "",
  required = false,
  autoComplete = "tel",
}) {
  // The stored number may be missing, null or not a string at all, so it is
  // normalised before it is split into a country and a national number.
  const initial = splitPhone(
    typeof value === "string" ? value : String(value ?? ""),
    defaultCountry,
  );
  const [country, setCountry] = useState(initial.country);
  const [national, setNational] = useState(initial.national);
  const [touched, setTouched] = useState(false);

  const options = countryOptions();
  const meta = findCountry(country) || findCountry(DEFAULT_COUNTRY);
  const nationalError = national ? validatePhoneNational(national, country) : "";
  const shownError = error || (touched ? nationalError : "");
  const describedBy = `${id}-help`;

  const emit = (nextCountry, nextNational) => {
    const nextError = nextNational
      ? validatePhoneNational(nextNational, nextCountry)
      : "required";
    onChange?.(nextError ? "" : buildE164(nextCountry, nextNational));
  };

  const handleCountry = (code) => {
    setCountry(code);
    setTouched(true);
    emit(code, national);
  };

  const handleNational = (raw) => {
    const digits = String(raw).replace(/[^\d\s]/g, "");
    setNational(digits);
    setTouched(true);
    emit(country, digits);
  };

  return (
    <div>
      {label ? (
        <label
          htmlFor={id}
          className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted"
        >
          {label}
          {required ? <span className="text-brand-text"> *</span> : null}
        </label>
      ) : null}

      <div className="flex gap-2">
        <SearchableSelect
          id={`${id}-country`}
          options={options}
          value={country}
          onChange={handleCountry}
          ariaLabel="Country calling code"
          searchPlaceholder="Search countries…"
          className="w-28 shrink-0"
          buttonClassName="h-12"
          panelMinWidth={288}
          renderValue={(option) => (
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true">{option.flag}</span>
              <span className="text-muted">{option.dial}</span>
            </span>
          )}
          renderOption={(option, isSelected) => (
            <span className="flex min-w-0 items-center gap-2">
              <span aria-hidden="true">{option.flag}</span>
              <span className="truncate">{option.label}</span>
              <span className={isSelected ? "text-brand-text" : "text-faint"}>
                {option.dial}
              </span>
            </span>
          )}
        />

        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          value={national}
          onChange={(event) => handleNational(event.target.value)}
          onBlur={() => setTouched(true)}
          placeholder={meta.nationalLengths ? `${meta.nationalLengths[0]} digits` : "Phone number"}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError || hint ? describedBy : undefined}
          className={`h-12 w-full rounded-xl bg-surface px-3 text-sm text-ink outline-none transition-colors placeholder:text-faint ${FIELD_FOCUS_RING} ${fieldBorderTone(Boolean(shownError))}`}
        />
      </div>

      {shownError ? (
        <p id={describedBy} className="mt-1 text-xs text-red-600">
          {shownError}
        </p>
      ) : hint ? (
        <p id={describedBy} className="mt-1 text-xs text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
