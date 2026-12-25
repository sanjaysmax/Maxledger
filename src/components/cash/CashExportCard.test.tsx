// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import CashExportCard from "./CashExportCard";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { CashExporter } from "../../hooks/cash/useCashExport";

afterEach(unmountAll);

function open(choices: Partial<CashExporter["choices"]> = {}, needsChoice = false) {
  const set = vi.fn();
  const runExport = vi.fn();
  const exporter = {
    set,
    runExport,
    choices: {
      content: "events",
      mode: "all",
      categories: [],
      clients: [],
      periodChoice: "all",
      ...choices
    },
    memberOptions: [],
    periodInvalid: false,
    needsChoice,
    teamCount: 1,
    selection: { events: [{}], label: "All events" }
  } as unknown as CashExporter;
  const host = render(
    <CashExportCard
      exporter={exporter}
      categoryChoices={["Wedding"]}
      categoryLabel={name => name}
      eventClients={[]}
      yearOptions={["2026"]}
    />
  );
  return { host, set, runExport };
}

describe("CashExportCard", () => {
  it("runs the export for the button tapped", async () => {
    const { runExport } = open();
    for (const name of ["Export Excel", "Export PDF", "Export CSV"]) {
      await click(buttonNamed(name));
    }
    expect(runExport.mock.calls).toEqual([["excel"], ["pdf"], ["csv"]]);
  });

  it("says how many events will be exported, but not before a choice", () => {
    expect(open().host.textContent).toContain("1 event will be exported (All events).");
    unmountAll();
    expect(open({}, true).host.textContent).not.toContain("will be exported");
  });

  it("adds and removes a picked category", async () => {
    const { set } = open({ mode: "category", categories: ["Wedding"] });
    await click(buttonNamed("Wedding"));
    await click(buttonNamed("No category"));
    const [remove, add] = set.mock.calls.map(call => call[1]);
    expect(remove(["Wedding"])).toEqual([]);
    expect(add([])).toHaveLength(1);
  });
});
