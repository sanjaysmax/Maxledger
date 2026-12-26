import { describe, expect, it } from "vitest";
import { billTotal } from "../cash/myBills";
import { mergeData } from "./dataMerge";
import { saveMyBill } from "./ledgerChanges";
import { decodeLedger, encodeLedger } from "./ledgerFormat";
import { validateAppData } from "./restore";
import type { AppData, MyBill } from "../../types";

const bill = (over: Partial<MyBill> = {}): MyBill => ({
  id: "e1",
  myAmount: 100.1,
  members: [{ id: "m1", amount: 200.2 }],
  createdAt: 1,
  updatedAt: 1,
  ...over
});

const ledger = (myBills?: MyBill[]): AppData => ({
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: [],
  ...(myBills ? { myBills } : {})
});

describe("My Bills saved data", () => {
  it("totals my payment and member amounts exactly; blanks count as nothing", () => {
    expect(billTotal(bill())).toBe(300.3);
    expect(billTotal(bill({ myAmount: undefined, members: [{ id: "m1" }] }))).toBe(0);
  });

  it("stores paise and reads rupees back", () => {
    const stored = encodeLedger(ledger([bill()]));

    expect(stored.myBills?.[0].myAmount).toBe(10010);
    expect(stored.myBills?.[0].members[0].amount).toBe(20020);
    expect((decodeLedger(stored) as AppData).myBills).toEqual([bill()]);
    expect("myBills" in encodeLedger(ledger())).toBe(false);
  });

  it("keeps the newest edit when two copies merge", () => {
    const newer = bill({ myAmount: 5, updatedAt: 2 });

    expect(mergeData(ledger([bill()]), ledger([newer])).myBills).toEqual([newer]);
  });

  it("keeps bills when the other copy has none (old app version)", () => {
    expect(mergeData(ledger([bill()]), ledger()).myBills).toEqual([bill()]);
    expect(mergeData(ledger(), ledger()).myBills).toBeUndefined();
  });

  it("restores bills and drops bad values", () => {
    const raw = {
      ...ledger(),
      myBills: [
        bill({ clientName: "Ravi" }),
        bill({ id: "e2", myAmount: -5, members: [{ id: "m1", amount: NaN }] }),
        { members: [] }
      ]
    };
    const { data, skipped } = validateAppData(raw);

    expect(data.myBills?.[0]).toEqual(bill({ clientName: "Ravi" }));
    expect(data.myBills?.[1].myAmount).toBeUndefined();
    expect(data.myBills?.[1].members[0].amount).toBeUndefined();
    expect(data.myBills).toHaveLength(2);
    expect(skipped).toBe(1);
  });

  it("restores a backup made before My Bills", () => {
    expect(validateAppData(ledger()).data.myBills).toBeUndefined();
  });

  it("does not bring back a deleted event because its bill survived", () => {
    const raw = { ...ledger([bill()]), deletedTransactionIds: ["e1"] };

    expect(validateAppData(raw).data.deletedTransactionIds).toEqual(["e1"]);
  });

  it("saves one bill per event and changes nothing else", () => {
    const before = ledger([bill()]);
    const after = saveMyBill(before, bill({ myAmount: 7 }), 50);

    expect(after.myBills).toEqual([bill({ myAmount: 7, updatedAt: 50 })]);
    expect({ ...after, myBills: before.myBills }).toEqual(before);
  });
});
