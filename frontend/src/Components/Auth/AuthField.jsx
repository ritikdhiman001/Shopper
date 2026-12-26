import { FIELD_FOCUS_RING, fieldBorderTone } from "../../lib/fieldStyles";

/**
 * Shared labelled field for the auth screens (Login and Register).
 *
 * Keeping one component means both forms share identical label typography,
 * spacing, input height and focus treatment. The border stays constant and the
 * focused state is expressed as an accessible focus ring, never a border swap.
 */
export const authFieldClass =
  `h-12 w-full rounded-xl bg-surface px-4 text-sm text-ink outline-none transition-colors duration-200 placeholder:text-faint ${FIELD_FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-60`;

export const AuthField = ({
  id,
  label,
  Icon,
  error,
  hint,
  className = "",
  inputClassName = "",
  rightSlot,
  ...props
}) => {
  const messageId = `${id}-help`;
  const describedBy = error || hint ? messageId : undefined;

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted"
      >
        {label}
        {props.required ? <span className="text-brand-text"> *</span> : null}
      </label>

      <div className="relative">
        {Icon ? (
          <Icon
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint"
          />
        ) : null}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${authFieldClass} ${Icon ? "pl-11" : ""} ${fieldBorderTone(
            Boolean(error),
          )} ${inputClassName}`}
          {...props}
        />
        {rightSlot}
      </div>

      {error ? (
        <p id={messageId} className="mt-1.5 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="mt-1.5 text-xs text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
};
