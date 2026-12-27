import { findCountry, DEFAULT_COUNTRY } from "../../lib/countries";
import {
  applyLocationChange,
  toLocationOptions,
} from "../../lib/locations";
import { useCities, useStates } from "../../hooks/useLocations";
import { fieldBorderTone } from "../../lib/fieldStyles";
import CountrySelect from "./CountrySelect";
import SearchableSelect from "./SearchableSelect";

const labelClass =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted";

const ErrorText = ({ children }) =>
  children ? <p className="mt-1 text-xs text-red-600">{children}</p> : null;

/**
 * Country → State → City → Hometown/Area → Landmark address block.
 *
 * State and city options load live from the location service. Each child is
 * cleared when its parent changes, so a stale value can never be submitted.
 * The searchable dropdowns accept a typed value and fall back to a plain text
 * input when the service is unavailable, so manual entry always works.
 *
 * The value may come from the API with missing fields, or be absent entirely
 * before an address exists, so it is read defensively throughout.
 */
export default function AddressFields({
  value,
  onChange,
  errors = {},
  fieldClass = "",
  idPrefix = "addr",
}) {
  const source =
    value && typeof value === "object" ? value : { country: DEFAULT_COUNTRY };
  const countryName = findCountry(source.country)?.name || "";
  const { states, loading: statesLoading } = useStates(countryName);
  const { cities, loading: citiesLoading } = useCities(
    countryName,
    source.state,
  );

  const stateOptions = toLocationOptions(states);
  const cityOptions = toLocationOptions(cities);
  const inputClass = (key) =>
    `${fieldClass} ${fieldBorderTone(Boolean(errors[key]))}`.trim();

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-address`} className="sr-only">
          Street address
        </label>
        <input
          id={`${idPrefix}-address`}
          className={inputClass("address")}
          placeholder="House no., building, street"
          autoComplete="address-line1"
          value={source.address || ""}
          onChange={(event) => onChange?.({ address: event.target.value })}
        />
        <ErrorText>{errors.address}</ErrorText>
      </div>

      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-country`}>
          Country
        </label>
        <CountrySelect
          id={`${idPrefix}-country`}
          value={source.country}
          onChange={(code) => onChange?.(applyLocationChange("country", code))}
          ariaLabel="Country"
          error={errors.country}
        />
        <ErrorText>{errors.country}</ErrorText>
      </div>

      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-state`}>
          State / Province
        </label>
        {statesLoading ? (
          <input
            id={`${idPrefix}-state`}
            className={inputClass("state")}
            placeholder="Loading states…"
            disabled
          />
        ) : stateOptions.length ? (
          <SearchableSelect
            id={`${idPrefix}-state`}
            options={stateOptions}
            value={source.state || ""}
            onChange={(name) => onChange?.(applyLocationChange("state", name))}
            ariaLabel="State or province"
            placeholder="Select state"
            searchPlaceholder="Search states…"
            allowCustom
            emptyText="Type to enter your state"
            buttonClassName={fieldBorderTone(Boolean(errors.state))}
          />
        ) : (
          <input
            id={`${idPrefix}-state`}
            className={inputClass("state")}
            placeholder="Enter state / province"
            autoComplete="address-level1"
            value={source.state || ""}
            onChange={(event) =>
              onChange?.(applyLocationChange("state", event.target.value))
            }
          />
        )}
        <ErrorText>{errors.state}</ErrorText>
      </div>

      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-city`}>
          City
        </label>
        {citiesLoading ? (
          <input
            id={`${idPrefix}-city`}
            className={inputClass("city")}
            placeholder="Loading cities…"
            disabled
          />
        ) : cityOptions.length ? (
          <SearchableSelect
            id={`${idPrefix}-city`}
            options={cityOptions}
            value={source.city || ""}
            onChange={(name) => onChange?.(applyLocationChange("city", name))}
            ariaLabel="City"
            placeholder={source.state ? "Select city" : "Select a state first"}
            searchPlaceholder="Search cities…"
            allowCustom
            emptyText="Type to enter your city"
            buttonClassName={fieldBorderTone(Boolean(errors.city))}
          />
        ) : (
          <input
            id={`${idPrefix}-city`}
            className={inputClass("city")}
            placeholder="Enter city"
            autoComplete="address-level2"
            value={source.city || ""}
            onChange={(event) =>
              onChange?.(applyLocationChange("city", event.target.value))
            }
          />
        )}
        <ErrorText>{errors.city}</ErrorText>
      </div>

      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-area`}>
          Hometown / Area
        </label>
        <input
          id={`${idPrefix}-area`}
          className={inputClass("area")}
          placeholder="Hometown or locality"
          autoComplete="address-line2"
          value={source.area || ""}
          onChange={(event) => onChange?.({ area: event.target.value })}
        />
        <ErrorText>{errors.area}</ErrorText>
      </div>

      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-landmark`}>
          Landmark
        </label>
        <input
          id={`${idPrefix}-landmark`}
          className={inputClass("landmark")}
          placeholder="Nearby landmark (optional)"
          value={source.landmark || ""}
          onChange={(event) => onChange?.({ landmark: event.target.value })}
        />
        <ErrorText>{errors.landmark}</ErrorText>
      </div>

      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-zip`}>
          Postal code
        </label>
        <input
          id={`${idPrefix}-zip`}
          className={inputClass("zip")}
          placeholder="Postal / ZIP code"
          autoComplete="postal-code"
          value={source.zip || ""}
          onChange={(event) => onChange?.({ zip: event.target.value })}
        />
        <ErrorText>{errors.zip}</ErrorText>
      </div>

      <p className="text-xs text-faint sm:col-span-2">
        Locations load from a public directory. Can’t find yours? Just type it
        in — manual entry always works.
      </p>
    </div>
  );
}
