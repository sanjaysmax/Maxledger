import type { MyBill, MyBillMember } from "../../types";
import { isObj, timestampOr, validAmount } from "./restoreChecks";

const text = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const amount = (value: unknown): number | undefined =>
  validAmount(value) ? value : undefined;

/** A saved My Bills record for a restore. A bad amount is left blank. */
export function checkMyBill(item: Record<string, unknown>, now: number): MyBill | string {
  if (typeof item.id !== "string" || !item.id) return "missing id";
  if (!Array.isArray(item.members)) return "members missing";

  const members: MyBillMember[] = item.members.flatMap(entry =>
    isObj(entry) && typeof entry.id === "string" && entry.id
      ? [{ id: entry.id, name: text(entry.name), amount: amount(entry.amount) }]
      : []
  );
  const created = timestampOr(item.createdAt, now);

  return {
    id: item.id,
    clientName: text(item.clientName),
    eventName: text(item.eventName),
    location: text(item.location),
    date: text(item.date),
    inTime: text(item.inTime),
    outTime: text(item.outTime),
    myAmount: amount(item.myAmount),
    note: text(item.note),
    members,
    createdAt: created,
    updatedAt: timestampOr(item.updatedAt, created)
  };
}
