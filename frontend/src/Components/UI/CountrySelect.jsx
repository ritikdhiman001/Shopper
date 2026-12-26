import { useMemo } from "react";
import SearchableSelect from "./SearchableSelect.jsx";
import { countryOptions, findCountry, DEFAULT_COUNTRY } from "../../lib/countries.js";
import { fieldBorderTone } from "../../lib/fieldStyles.js";

/**
 * Address country selector built on the shared searchable dropdown.
 */
export default function CountrySelect({
  id,
  value,
  onChange,
  ariaLabel = "Country",
  error = "",
  disabled = false,
  className = "",
}) {
  const options = useMemo(() => countryOptions(), []);
  // A country that is missing or not one of the bundled codes falls back to
  // the default, so the dropdown always has a valid selection.
  const selected = findCountry(value) ? value : DEFAULT_COUNTRY;

  return (
    <div className={className}>
      <SearchableSelect
        id={id}
        options={options}
        value={selected}
        onChange={(code) => onChange?.(code)}
        ariaLabel={ariaLabel}
        placeholder="Select country"
        searchPlaceholder="Search countries…"
        disabled={disabled}
        buttonClassName={fieldBorderTone(Boolean(error))}
        panelMinWidth={256}
        renderValue={(option) => (
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true">{option.flag}</span>
            <span className="truncate">{option.label}</span>
          </span>
        )}
      />
    </div>
  );
}
