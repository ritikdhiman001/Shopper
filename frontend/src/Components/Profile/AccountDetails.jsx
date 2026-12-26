import { LogOut, ShieldCheck } from "lucide-react";
import { Button } from "../UI/Primitives";
import { accountSummary } from "../../lib/profile";

/**
 * Account details and sign-out.
 *
 * The account id, account type and join date are shown for reference only —
 * they are decided by the server and are never editable by the shopper.
 */
export default function AccountDetails({ profile = {}, onLogout }) {
  const summary = accountSummary(profile);

  return (
    <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
      <h2 className="font-display text-lg font-semibold text-ink">
        Account details
      </h2>
      <p className="mt-1 text-sm text-muted">
        These identifiers are managed by Shopper and cannot be edited.
      </p>

      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
        {summary.map((row) => (
          <div
            key={row.label}
            className="rounded-2xl border border-line bg-mist/40 p-4"
          >
            <dt className="text-xs font-semibold uppercase tracking-wide text-faint">
              {row.label}
            </dt>
            <dd className="mt-1 truncate font-mono text-sm font-semibold text-ink">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <span className="inline-flex items-center gap-2 text-xs text-muted">
          <ShieldCheck size={15} className="text-emerald-600" />
          Your session is protected by a signed token.
        </span>
        <Button variant="outline" onClick={onLogout} className="ml-auto">
          <LogOut size={15} /> Log out
        </Button>
      </div>
    </section>
  );
}
