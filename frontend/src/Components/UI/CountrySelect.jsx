import { useMemo } from "react";
import SearchableSelect from "./SearchableSelect.jsx";
import { countryOptions, findCountry, DEFAULT_COUNTRY } from "../../lib/countries.js";

/**
 * Address country selector built on the shared searchable dropdown.
 */
export default function CountrySelect({
  id,
  value = DEFAULT_COUNTRY,
  onChange,
  ariaLabel = "Country",
  error = "",
  disabled = false,
  className = "",
}) {
  const options = useMemo(() => countryOptions(), []);
  return (
    <div className={className}>
      <SearchableSelect
        id={id}
        options={options}
        value={findCountry(value) ? value : DEFAULT_COUNTRY}
        onChange={(code) => onChange?.(code)}
        ariaLabel={ariaLabel}
        placeholder="Select country"
        searchPlaceholder="Search countries…"
        disabled={disabled}
        buttonClassName={error ? "border-red-400 focus-visible:border-red-500" : ""}
        panelClassName="min-w-[16rem]"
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
