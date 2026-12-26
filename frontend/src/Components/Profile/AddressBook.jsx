import { useState } from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Button, EmptyState } from "../UI/Primitives";
import { asRecordList, formatAddressLine } from "../../lib/profile";
import { findCountry } from "../../lib/countries";

/**
 * The customer's address book.
 *
 * Every card shows one saved address. The default shipping address is marked
 * and can be moved to another card; deleting the default promotes another
 * address on the server.
 */
export default function AddressBook({
  addresses,
  onAdd,
  onEdit,
  onDelete,
  onSetDefault,
  busyId = "",
}) {
  const [confirmId, setConfirmId] = useState("");

  // The list comes from the API, so entries that are missing or not objects
  // are dropped before they are read.
  const list = asRecordList(addresses);

  if (!list.length) {
    return (
      <EmptyState
        icon={<MapPin size={34} className="text-faint" />}
        title="No saved addresses"
        description="Add a delivery address so checkout is one tap faster next time."
        action={
          <Button className="mt-3" onClick={onAdd}>
            <Plus size={15} /> Add address
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {list.map((address, index) => {
        const country = findCountry(address.country);
        const confirming = confirmId === address.id;
        const key = address.id || `address-${index}`;

        return (
          <article
            key={key}
            className={`flex flex-col rounded-3xl border bg-surface p-5 transition-colors ${
              address.isDefault ? "border-brand-solid/50" : "border-line"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-semibold text-ink">
                  {address.label || "Address"}
                </h3>
                {address.isDefault ? (
                  <span className="rounded-full bg-brand-solid px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    Default
                  </span>
                ) : null}
              </div>
              <span className="text-lg" aria-hidden="true">
                {country?.flag || "🌍"}
              </span>
            </div>

            <p className="mt-3 text-sm font-semibold text-ink">
              {address.name || "Recipient"}
            </p>
            <p className="text-xs text-muted">{address.phone || "No phone"}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {formatAddressLine(address) || "No address details saved"}
            </p>
            {country?.name ? (
              <p className="mt-1 text-xs text-faint">{country.name}</p>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              {!address.isDefault ? (
                <button
                  type="button"
                  onClick={() => onSetDefault?.(address.id)}
                  disabled={busyId === address.id}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-mist disabled:opacity-60"
                >
                  <Star size={14} className="text-brand-text" />
                  Set default
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => onEdit?.(address)}
                disabled={busyId === address.id}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-mist disabled:opacity-60"
              >
                <Pencil size={14} /> Edit
              </button>

              {confirming ? (
                <span className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onDelete?.(address.id)}
                    disabled={busyId === address.id}
                    className="inline-flex h-9 items-center rounded-full bg-red-600 px-3.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmId("")}
                    className="inline-flex h-9 items-center rounded-full px-2 text-sm font-semibold text-muted transition-colors hover:bg-mist"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmId(address.id)}
                  disabled={busyId === address.id}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-60"
                >
                  <Trash2 size={14} /> Delete
                </button>
              )}
            </div>
          </article>
        );
      })}

      <button
        type="button"
        onClick={onAdd}
        className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-line bg-mist/40 text-sm font-semibold text-muted transition-colors hover:border-ink/30 hover:text-ink"
      >
        <Plus size={20} />
        Add another address
      </button>
    </div>
  );
}
