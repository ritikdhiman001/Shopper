import { Fragment } from "react";
import { LoaderCircle } from "lucide-react";

/**
 * A small set of building blocks shared by every admin table.
 *
 * On desktop (`lg` and up) rows render inside a single, vertically scrolling
 * table with a sticky header. Below `lg` the same columns render as a stack of
 * cards, so phones and tablets never have to scroll a wide table sideways.
 *
 * A column is described with:
 *   { key, header, align, cell(row, index), className, headClassName,
 *     mobile, mobileLabel }
 *
 * `mobile` controls where a column lands in the card layout:
 *   "title"  – shown at the top of the card (usually the primary identity)
 *   "footer" – shown in the card's action footer
 *   "hide"   – desktop only
 *   anything else – a labelled field in the card body
 */
const ALIGN = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

const alignClass = (value) => ALIGN[value] || "text-left";

export const DataTableShell = ({ header, children, className = "" }) => (
  <section
    className={`overflow-hidden rounded-2xl border border-line bg-surface shadow-sm ${className}`}
  >
    {header ? (
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        {header}
      </div>
    ) : null}
    {children}
  </section>
);

export const DataTableState = ({
  loading = false,
  error = "",
  onRetry,
  empty,
  label = "items",
  className = "py-20",
}) => {
  if (loading) {
    return (
      <div className={`grid place-items-center gap-2 ${className}`}>
        <LoaderCircle
          className="h-9 w-9 animate-spin text-muted"
          aria-hidden="true"
        />
        <span className="sr-only">Loading {label}</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`px-6 text-center ${className}`}>
        <p className="font-semibold text-red-600 dark:text-red-400">{error}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 text-sm font-semibold text-brand-text hover:underline"
          >
            Try again
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center px-6 text-center ${className}`}
    >
      {empty?.icon ? (
        <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-mist text-muted">
          {empty.icon}
        </div>
      ) : null}
      <p className="font-display font-semibold text-ink">
        {empty?.title || "Nothing here yet"}
      </p>
      {empty?.description ? (
        <p className="mt-1 max-w-sm text-sm text-muted">{empty.description}</p>
      ) : null}
      {empty?.action ? <div className="mt-4">{empty.action}</div> : null}
    </div>
  );
};

const DefaultMobileCard = ({ columns, row, index }) => {
  const titleColumns = columns.filter((column) => column.mobile === "title");
  const footerColumns = columns.filter((column) => column.mobile === "footer");
  const metaColumns = columns.filter(
    (column) =>
      column.mobile !== "title" &&
      column.mobile !== "footer" &&
      column.mobile !== "hide",
  );

  const renderCell = (column) =>
    column.cell ? column.cell(row, index) : row[column.key];

  return (
    <div className="min-w-0">
      {titleColumns.length ? (
        <div className="flex flex-col gap-1">
          {titleColumns.map((column) => (
            <Fragment key={column.key}>{renderCell(column)}</Fragment>
          ))}
        </div>
      ) : null}

      {metaColumns.length ? (
        <dl className="mt-3 grid grid-cols-1 gap-x-5 gap-y-2.5 sm:grid-cols-2">
          {metaColumns.map((column) => (
            <div key={column.key} className="min-w-0">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-faint">
                {column.mobileLabel ??
                  (typeof column.header === "string"
                    ? column.header
                    : column.key)}
              </dt>
              <dd
                className={`mt-0.5 break-words text-sm text-ink ${alignClass(
                  column.align,
                )}`}
              >
                {renderCell(column)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {footerColumns.length ? (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          {footerColumns.map((column) => (
            <Fragment key={column.key}>{renderCell(column)}</Fragment>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export const DataTable = ({
  columns = [],
  rows = [],
  rowKey = (row, index) => row?.id ?? index,
  loading = false,
  error = "",
  onRetry,
  empty,
  header,
  ariaLabel = "Data table",
  label = "items",
  maxHeightClass = "lg:max-h-[calc(100dvh-16rem)]",
  minWidthClass = "",
  stickyHead = true,
  dense = false,
  renderExpanded,
  isExpanded,
  rowClassName = "",
  mobileCard,
  className = "",
  stateClassName,
}) => {
  const showState = loading || Boolean(error) || rows.length === 0;
  const cellPadding = dense ? "px-4 py-3" : "px-5 py-3.5";

  return (
    <DataTableShell header={header} className={className}>
      {showState ? (
        <DataTableState
          loading={loading}
          error={error}
          onRetry={onRetry}
          empty={empty}
          label={label}
          className={stateClassName}
        />
      ) : (
        <>
          <div
            className={`hidden overflow-auto lg:block ${maxHeightClass}`}
          >
            <table
              className={`w-full border-collapse text-left text-sm ${minWidthClass}`}
              aria-label={ariaLabel}
            >
              <thead
                className={stickyHead ? "sticky top-0 z-10 bg-mist" : "bg-mist"}
              >
                <tr className="text-[11px] font-bold uppercase tracking-wider text-muted">
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={`whitespace-nowrap font-bold ${cellPadding} ${alignClass(
                        column.align,
                      )} ${column.headClassName || ""}`}
                    >
                      {column.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {rows.map((row, index) => {
                  const key = rowKey(row, index);
                  const expanded = isExpanded ? Boolean(isExpanded(row)) : false;
                  return (
                    <Fragment key={key}>
                      <tr
                        className={`align-top transition-colors hover:bg-mist/40 ${rowClassName}`}
                      >
                        {columns.map((column) => (
                          <td
                            key={column.key}
                            className={`${cellPadding} ${alignClass(
                              column.align,
                            )} ${column.className || ""}`}
                          >
                            {column.cell
                              ? column.cell(row, index)
                              : row[column.key]}
                          </td>
                        ))}
                      </tr>
                      {expanded && renderExpanded ? (
                        <tr className="bg-mist/20">
                          <td
                            colSpan={columns.length}
                            className={dense ? "px-4 py-4" : "px-5 py-4"}
                          >
                            {renderExpanded(row)}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line/70 lg:hidden" aria-label={ariaLabel}>
            {rows.map((row, index) => {
              const key = rowKey(row, index);
              const expanded = isExpanded ? Boolean(isExpanded(row)) : false;
              return (
                <li key={key} className="p-4">
                  {mobileCard ? (
                    mobileCard(row, index)
                  ) : (
                    <DefaultMobileCard
                      columns={columns}
                      row={row}
                      index={index}
                    />
                  )}
                  {expanded && renderExpanded ? (
                    <div className="mt-4 border-t border-line pt-4">
                      {renderExpanded(row)}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </DataTableShell>
  );
};

export const Pagination = ({
  page,
  totalPages,
  total,
  hasMore,
  loading = false,
  onChange,
  className = "",
}) => {
  if (!total) return null;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 ${className}`}
    >
      <p className="text-xs text-muted">
        Page {page} of {Math.max(1, totalPages || 1)} · {total} total
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => onChange?.(Math.max(1, page - 1))}
          className="h-9 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={!hasMore || loading}
          onClick={() => onChange?.(page + 1)}
          className="h-9 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
};
