import { Fragment } from "react";
import {
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
} from "lucide-react";

const ALIGN = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

export const StatusBadge = ({ children, className = "" }) => (
  <span
    className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${className || "bg-mist text-muted"}`}
  >
    {children}
  </span>
);

export const TableActionButton = ({
  children,
  label,
  title,
  onClick,
  disabled = false,
  tone = "default",
  type = "button",
}) => {
  const tones = {
    default: "hover:border-line hover:bg-mist hover:text-ink",
    danger:
      "hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400",
    success:
      "hover:border-emerald-500/30 hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400",
    warning:
      "hover:border-amber-500/30 hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={title || label}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line/70 bg-surface text-muted transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]}`}
    >
      {children}
    </button>
  );
};

const DataTable = ({
  columns,
  rows = [],
  rowKey = (row, index) => row?.id ?? index,
  loading = false,
  error = "",
  onRetry,
  empty,
  header,
  tableLabel,
  renderMobileItem,
  renderExpanded,
  isRowExpanded,
  minHeightClass = "lg:min-h-[calc(100vh-12rem)]",
}) => {
  const isEmpty = rows.length === 0;

  let state = null;
  if (loading && isEmpty) {
    state = (
      <div className="flex min-h-64 flex-col items-center justify-center gap-3 py-16">
        <LoaderCircle className="h-8 w-8 animate-spin text-muted" />
        <span className="sr-only">Loading…</span>
      </div>
    );
  } else if (error && isEmpty) {
    state = (
      <div className="flex min-h-64 flex-col items-center justify-center px-6 py-16 text-center">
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
  } else if (isEmpty) {
    const Icon = empty?.icon;
    state = (
      <div className="flex min-h-64 flex-col items-center justify-center px-6 py-16 text-center">
        {Icon ? (
          <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-mist text-muted">
            <Icon className="h-7 w-7" />
          </div>
        ) : null}
        <h3 className="font-display font-semibold text-ink">
          {empty?.title || "Nothing to show"}
        </h3>
        {empty?.description ? (
          <p className="mt-1 max-w-sm text-sm text-muted">{empty.description}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="overflow-clip rounded-2xl border border-line bg-surface shadow-sm">
      {header}

      {state ? (
        <div className={minHeightClass}>{state}</div>
      ) : (
        <>
          <div className={`hidden md:block ${minHeightClass}`}>
            <table
              className="w-full table-auto text-left text-sm"
              aria-label={tableLabel}
            >
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={`sticky top-0 z-10 whitespace-nowrap border-b border-line bg-surface/95 px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted backdrop-blur first:pl-5 last:pr-5 ${
                        ALIGN[column.align || "left"]
                      } ${column.className || ""} ${column.headerClassName || ""}`}
                    >
                      {column.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row, index) => {
                  const expanded = isRowExpanded
                    ? Boolean(isRowExpanded(row))
                    : false;
                  return (
                    <Fragment key={rowKey(row, index)}>
                      <tr
                        className={`align-middle transition-colors hover:bg-mist/60 ${
                          expanded ? "bg-mist/40" : ""
                        }`}
                      >
                        {columns.map((column) => (
                          <td
                            key={column.key}
                            className={`px-4 py-3.5 text-sm text-ink first:pl-5 last:pr-5 ${
                              ALIGN[column.align || "left"]
                            } ${column.className || ""} ${
                              column.cellClassName || ""
                            }`}
                          >
                            {column.render
                              ? column.render(row, index)
                              : row[column.key]}
                          </td>
                        ))}
                      </tr>
                      {expanded && renderExpanded ? (
                        <tr className="bg-mist/30">
                          <td
                            colSpan={columns.length}
                            className="px-5 py-4"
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

          <ul className="divide-y divide-line md:hidden">
            {rows.map((row, index) => {
              const expanded = isRowExpanded
                ? Boolean(isRowExpanded(row))
                : false;
              return (
                <li key={rowKey(row, index)} className="px-4 py-4">
                  {renderMobileItem ? (
                    renderMobileItem(row, index)
                  ) : (
                    <dl className="grid gap-1.5">
                      {columns
                        .filter(
                          (column) =>
                            column.key !== "actions" && column.mobile !== false,
                        )
                        .map((column) => (
                          <div
                            key={column.key}
                            className="flex items-start justify-between gap-3"
                          >
                            <dt className="text-xs font-semibold uppercase tracking-wide text-faint">
                              {column.header}
                            </dt>
                            <dd className="min-w-0 text-right text-sm text-ink">
                              {column.render
                                ? column.render(row, index)
                                : row[column.key]}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  )}
                  {expanded && renderExpanded ? (
                    <div className="mt-3 border-t border-line pt-3">
                      {renderExpanded(row)}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};

export const Pagination = ({
  page,
  totalPages,
  total,
  hasMore,
  loading = false,
  onPrevious,
  onNext,
}) => {
  if (!total) return null;
  const buttonClass =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted">
        Page <span className="font-semibold text-ink">{page}</span> of{" "}
        {totalPages}
        <span className="mx-1.5 text-line">·</span>
        {total} total
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={onPrevious}
          className={buttonClass}
        >
          <ChevronLeft size={15} /> Previous
        </button>
        <button
          type="button"
          disabled={!hasMore || loading}
          onClick={onNext}
          className={buttonClass}
        >
          Next <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
};

export default DataTable;
