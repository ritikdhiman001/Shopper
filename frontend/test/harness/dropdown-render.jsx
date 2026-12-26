/**
 * Runtime harness: renders the shared dropdown components to prove they
 * render without a browser-only API and that the collapsed and expanded
 * states both produce markup.
 */
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";

import Menu from "../../src/Components/UI/Menu";
import Popover from "../../src/Components/UI/Popover";
import Collapse from "../../src/Components/UI/Collapse";
import Select from "../../src/Components/UI/Select";

const results = [];

const scenario = (name, fn) => {
  try {
    const html = fn();
    results.push({ name, ok: true, length: html.length });
  } catch (error) {
    results.push({
      name,
      ok: false,
      error: `${error.constructor.name}: ${error.message}`,
    });
  }
};

const wrap = (node) => renderToString(<MemoryRouter>{node}</MemoryRouter>);

scenario("Menu — closed", () =>
  wrap(
    <Menu
      label="Account"
      trigger={({ triggerRef, triggerProps }) => (
        <button ref={triggerRef} type="button" {...triggerProps}>
          Account
        </button>
      )}
    >
      {() => <span>My Profile</span>}
    </Menu>,
  ),
);

scenario("Popover — closed", () =>
  wrap(
    <Popover open={false} onClose={() => {}} label="Notifications">
      {() => <span>All caught up</span>}
    </Popover>,
  ),
);

scenario("Collapse — open", () =>
  wrap(
    <Collapse open>
      <p>Filters</p>
    </Collapse>,
  ),
);

scenario("Collapse — closed", () =>
  wrap(
    <Collapse open={false}>
      <p>Filters</p>
    </Collapse>,
  ),
);

scenario("Select — with options", () =>
  wrap(
    <Select
      value="newest"
      onChange={() => {}}
      options={[
        { value: "newest", label: "Newest" },
        { value: "oldest", label: "Oldest" },
      ]}
      ariaLabel="Sort products"
    />,
  ),
);

for (const result of results) {
  const status = result.ok ? "ok  " : "FAIL";
  console.log(`  ${status} ${result.name} (${result.length ?? result.error} chars)`);
}

const failures = results.filter((result) => !result.ok);
if (failures.length) {
  for (const failure of failures) {
    console.error(`  ${failure.name}: ${failure.error}`);
  }
  process.exit(1);
}
console.log(`\n${results.length}/${results.length} scenarios rendered`);
