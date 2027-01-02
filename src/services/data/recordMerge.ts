import type {
  CashDistribution,
  DistributionMember,
  DistributionPayment,
  PaymentReceipt,
  PendingPayment
} from "../../types";

/**
 * How two copies of the same records are combined: which copy is newer, and
 * how receipts, event members and payments are kept from both. Used by
 * dataMerge.ts, which merges the whole ledger. No storage or network code.
 */

/**
 * How far ahead of this device's clock a saved time may be before it is
 * treated as a wrong clock on the phone that wrote it.
 */
export const MAX_CLOCK_AHEAD_MS = 24 * 60 * 60 * 1000;

/**
 * The time used to decide which copy of a record is newer. A time more than a
 * day ahead of `now` can only come from a phone whose clock is wrong, so it
 * counts as `now`. Without this, that phone would win every conflict from then
 * on. The saved time itself is not changed.
 */
export function effectiveTime(
  item: { updatedAt?: number; createdAt?: number },
  now: number = Date.now()
): number {
  const time = item.updatedAt ?? item.createdAt ?? 0;

  return time > now + MAX_CLOCK_AHEAD_MS ? now : time;
}

/** JSON with object keys sorted, so equal content gives equal text on every device. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        )
      : v
  );
}

/**
 * Picks one of two copies of the same record. The later time wins. When the
 * times are equal, the copy whose content sorts higher wins. That rule gives
 * the same answer whichever device runs the merge, so two devices holding
 * different copies with the same time end up with the same data instead of
 * each keeping its own.
 */
export function pickNewer<T extends { updatedAt?: number; createdAt?: number }>(
  a: T,
  b: T,
  now: number
): T {
  const timeA = effectiveTime(a, now);
  const timeB = effectiveTime(b, now);

  if (timeA !== timeB) return timeB > timeA ? b : a;

  return canonicalJson(b) > canonicalJson(a) ? b : a;
}

export function mergeRecords<
  T extends {
    id: string;
    updatedAt?: number;
    createdAt?: number;
  }
>(local: T[], cloud: T[], now: number = Date.now()): T[] {
  const records = new Map<string, T>();

  for (const item of local) {
    records.set(item.id, item);
  }

  for (const item of cloud) {
    const existing = records.get(item.id);

    records.set(item.id, existing ? pickNewer(existing, item, now) : item);
  }

  return Array.from(records.values());
}

const stamp = (item: { updatedAt?: number; createdAt?: number }) => effectiveTime(item);

/**
 * Merges two copies of the pending payments.
 *
 * The newer copy of a payment decides its own fields (name, amount, status),
 * but the receipts are combined by id. Without this, two devices that each
 * record a receipt on the same payment would overwrite each other and one
 * receipt, which is real money, would silently disappear.
 *
 * Receipts listed in `removedReceiptIds` (their income entry was deleted) are
 * dropped, so a device that has not synced yet cannot bring them back.
 */
export function mergePendingPayments(
  local: PendingPayment[],
  cloud: PendingPayment[],
  removedReceiptIds: ReadonlySet<string> = new Set()
): PendingPayment[] {
  const localById = new Map(local.map(payment => [payment.id, payment]));
  const cloudById = new Map(cloud.map(payment => [payment.id, payment]));

  return mergeRecords(local, cloud).map(newest => {
    const fromLocal = localById.get(newest.id);
    const fromCloud = cloudById.get(newest.id);
    const other = newest === fromLocal ? fromCloud : fromLocal;

    const seen = new Set<string>();
    const receipts: PaymentReceipt[] = [];

    for (const receipt of [...newest.receipts, ...(other?.receipts ?? [])]) {
      if (seen.has(receipt.id) || removedReceiptIds.has(receipt.id)) continue;

      seen.add(receipt.id);
      receipts.push(receipt);
    }

    // Oldest first, so every device shows the same history in the same order.
    receipts.sort((a, b) => a.receivedDate.localeCompare(b.receivedDate));

    return {
      ...newest,
      receipts,
      updatedAt: Math.max(stamp(newest), other ? stamp(other) : 0)
    };
  });
}

/** Ids of every payment recorded inside the given cash distribution events. */
export function distributionPaymentIds(events: CashDistribution[] | undefined): string[] {
  return (events || []).flatMap(event =>
    event.members.flatMap(member => (member.payments || []).map(payment => payment.id))
  );
}

/** Ids of every member listed inside the given cash distribution events. */
export function distributionMemberIds(events: CashDistribution[] | undefined): string[] {
  return (events || []).flatMap(event => event.members.map(member => member.id));
}

/**
 * Adds the ids of payments and members removed from cash distribution events,
 * so another device cannot bring them back. Returns `deleted` itself when
 * nothing was removed.
 */
export function withDeletedPayments(
  deleted: string[],
  before: CashDistribution[] | undefined,
  after: CashDistribution[]
): string[] {
  const kept = new Set([
    ...distributionPaymentIds(after),
    ...distributionMemberIds(after)
  ]);
  const removed = [
    ...distributionPaymentIds(before),
    ...distributionMemberIds(before)
  ].filter(id => !kept.has(id));

  return removed.length ? Array.from(new Set([...deleted, ...removed])) : deleted;
}

/** The later amount change wins; a timed copy beats an untimed one. */
function newerAmount(
  fromNewerEvent: DistributionMember,
  other: DistributionMember | undefined
): DistributionMember {
  if (other?.updatedAt === undefined) return fromNewerEvent;
  if (fromNewerEvent.updatedAt === undefined) return other;

  return pickNewer(fromNewerEvent, other, Date.now());
}

/**
 * Merges two copies of the cash distribution events.
 *
 * The newer copy of an event decides its own fields. Its members and their
 * payments are combined by id with the other copy, and each member's amount
 * comes from the copy that changed it last. Without this, two devices
 * that each change the same event would overwrite each other and a member or
 * a payment, which is real money, would silently disappear.
 *
 * Members and payments listed in `removedIds` were deleted on some device,
 * so a device that has not synced yet cannot bring them back.
 */
export function mergeCashDistributions(
  local: CashDistribution[],
  cloud: CashDistribution[],
  removedIds: ReadonlySet<string> = new Set()
): CashDistribution[] {
  const localById = new Map(local.map(event => [event.id, event]));
  const cloudById = new Map(cloud.map(event => [event.id, event]));

  return mergeRecords(local, cloud).map(newest => {
    const fromLocal = localById.get(newest.id);
    const fromCloud = cloudById.get(newest.id);
    const other = newest === fromLocal ? fromCloud : fromLocal;

    // Members from the newer copy first, then any member only the other copy
    // has (added on the other device). A deleted member is dropped from both.
    const newestMembers = newest.members.filter(member => !removedIds.has(member.id));
    const newestIds = new Set(newestMembers.map(member => member.id));
    const extraMembers = (other?.members || []).filter(
      member => !newestIds.has(member.id) && !removedIds.has(member.id)
    );

    const members = [...newestMembers, ...extraMembers].map(member => {
      const otherMember = other?.members.find(item => item.id === member.id);
      const seen = new Set<string>();
      const payments: DistributionPayment[] = [];

      for (const payment of [
        ...(member.payments || []),
        ...(otherMember?.payments || [])
      ]) {
        if (seen.has(payment.id) || removedIds.has(payment.id)) continue;

        seen.add(payment.id);
        payments.push(payment);
      }

      // Oldest first, so every device shows the same history in the same order.
      payments.sort(
        (a, b) => a.paidDate.localeCompare(b.paidDate) || a.createdAt - b.createdAt
      );

      const { allocatedAmount, updatedAt } = newerAmount(member, otherMember);

      return { ...member, allocatedAmount, updatedAt, payments };
    });

    return {
      ...newest,
      members,
      updatedAt: Math.max(stamp(newest), other ? stamp(other) : 0)
    };
  });
}
