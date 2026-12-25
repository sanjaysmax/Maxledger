import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CashDistribution } from "../../types";
import { buildEventTeamListCsv, buildTeamList, buildTeamListCsv } from "../cash/teamList";
import { exportCSV } from "./cashFileExports";
import { saveFileToDevice } from "./files";

vi.mock("./files", () => ({ saveFileToDevice: vi.fn() }));
vi.mock("../ui/toast", () => ({ showToast: vi.fn(), showError: vi.fn() }));

const events: CashDistribution[] = [
  {
    id: "e",
    eventName: "=1+1",
    createdAt: 1,
    updatedAt: 1,
    members: [
      {
        id: "m",
        teamMemberId: "t",
        memberName: "@SUM(A1)",
        allocatedAmount: 100,
        payments: []
      }
    ]
  } as unknown as CashDistribution
];

/** No cell may start like a formula. */
const expectSafe = (csv: string) => {
  expect(csv).not.toMatch(/(^|,)"[=+\-@]/m);
  expect(csv).toContain("'@SUM(A1)");
};

describe("typed text in Cash Distribution CSV files is never run as a formula", () => {
  beforeEach(() => vi.mocked(saveFileToDevice).mockReset());

  it("in the events report", async () => {
    await exportCSV(events);
    const payload = vi.mocked(saveFileToDevice).mock.calls[0][1] as { text: string };

    expectSafe(payload.text);
    expect(payload.text).toContain("'=1+1");
  });

  it("in both team lists", () => {
    expectSafe(buildTeamListCsv(buildTeamList(events), true));
    expectSafe(buildEventTeamListCsv(events, true));
  });
});
