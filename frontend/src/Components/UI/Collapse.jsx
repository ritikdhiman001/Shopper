import {
  COLLAPSE_CONTENT_CLASS,
  COLLAPSE_WRAPPER_CLASS,
  collapseRowsClass,
} from "../../lib/dropdownStyles";

/**
 * A region that expands and collapses with a smooth height transition.
 *
 * The height is animated with `grid-template-rows`, which grows to whatever
 * the content needs without measuring anything in JavaScript. The content is
 * clipped while it is closed, so a long panel does not spill out of the
 * layout.
 */
export default function Collapse({
  open,
  children,
  className = "",
  innerClassName = "",
}) {
  return (
    <div
      className={`${COLLAPSE_WRAPPER_CLASS} ${collapseRowsClass(open)} ${className}`}
    >
      <div className={`${COLLAPSE_CONTENT_CLASS} ${innerClassName}`}>
        {children}
      </div>
    </div>
  );
}
