import { draftTotal, pendingDate, type BillDraft } from "../cash/myBills";
import { sumMoney } from "../money/money";
import { remainingAmount } from "../pending/pendingMath";
import type { PendingPayment } from "../../types";
import { parseAllocation } from "../money/amountInput";
import {
  escapeHtml,
  formatDate,
  formatDateTime12,
  formatTime12,
  money,
  today
} from "../money/format";
import { showToast } from "../ui/toast";
import { fileSafe } from "./excel";
import { savePdfDocument } from "./pdf";
import type { PdfWriter } from "./pdfWriter";
import { bannerHeader, htmlDocument, row, table } from "./reportTemplate";

const BLANK = "—";

/** Typed line breaks are kept. */
const noteHtml = (note: string) => escapeHtml(note).replace(/\n/g, "<br />");

/** The bill's words, in the order they are printed. Shared by both PDF kinds. */
function billContent(draft: BillDraft) {
  const amount = (text: string) => {
    const value = parseAllocation(text);
    return value === null ? BLANK : money(value);
  };
  const timing = [
    draft.inTime && `In: ${formatTime12(draft.inTime)}`,
    draft.outTime && `Out: ${formatTime12(draft.outTime)}`
  ]
    .filter(Boolean)
    .join("   ");

  return {
    details: [
      ["Client Name", draft.clientName.trim() || BLANK],
      ["Date", draft.date ? formatDate(draft.date) : BLANK],
      ["Event Name", draft.eventName.trim() || BLANK],
      ["Location", draft.location.trim() || BLANK],
      ["Timing", timing || BLANK]
    ],
    people: [
      ["My payment", amount(draft.myAmount)],
      ...draft.members.map(member => [member.name.trim() || BLANK, amount(member.amount)])
    ],
    total: money(draftTotal(draft)),
    note: draft.note.trim()
  };
}

export function drawMyBill(w: PdfWriter, draft: BillDraft): void {
  const bill = billContent(draft);

  w.titleBlock(["My Bill", `Generated ${formatDateTime12()}`]);

  for (const [label, value] of bill.details) {
    w.heading(label);
    w.table([{ header: "", weight: 1 }], [[value]], { header: false, size: 11 });
    w.closeUp(5); // tight, so a team of seven still fits on one page
  }

  w.heading("Team Members and Individual Payments");
  w.table(
    [
      { header: "Name", weight: 70 },
      { header: "Amount", weight: 30, align: "right" }
    ],
    bill.people,
    { size: 10 }
  );

  w.amountBlock("Total Bill", bill.total, "#effaf4");

  if (bill.note) w.paragraph(`Note: ${bill.note}`);
}

function billHtml(draft: BillDraft): string {
  const bill = billContent(draft);
  const panel = (title: string, content: string) =>
    `<section class="panel"><div class="panel-heading"><div><h2>${title}</h2></div></div>${content}</section>`;

  return [
    bannerHeader(`My Bill · ${today()}`),
    ...bill.details.map(([label, value]) => panel(label, `<p>${escapeHtml(value)}</p>`)),
    panel(
      "Team Members and Individual Payments",
      table({
        headers: ["Name", "Amount"],
        rows: bill.people.map(line => row(line.map(escapeHtml))).join("")
      })
    ),
    panel("Total Bill", `<p><strong>${escapeHtml(bill.total)}</strong></p>`),
    ...(bill.note ? [panel("Notes", `<p>${noteHtml(bill.note)}</p>`)] : [])
  ].join("");
}

/** A pending payment laid out as a bill: the money still due is my payment. */
const pendingDraft = (payment: PendingPayment): BillDraft => ({
  clientName: payment.clientName || "",
  eventName: payment.customerName,
  location: payment.location || "",
  date: pendingDate(payment),
  inTime: payment.inTime || "",
  outTime: payment.outTime || "",
  myAmount: String(remainingAmount(payment)),
  note: "",
  members: []
});

const totalDue = (payments: PendingPayment[]): string =>
  money(sumMoney(payments.map(remainingAmount)));

export function buildMyBillHtml(draft: BillDraft): string {
  return htmlDocument({ title: "My Bill", theme: "navy", body: billHtml(draft) });
}

/** One compact card per bill: name and total, one line of details, then who gets what. */
function compactBill(draft: BillDraft) {
  const bill = billContent(draft);
  const [client, date, event, location, timing] = bill.details.map(([, value]) => value);

  return {
    title: event,
    meta: [date, `Client ${client}`, location].filter(v => v !== BLANK).join(" - "),
    times: timing === BLANK ? "" : timing,
    total: `Total ${bill.total}`,
    people: bill.people,
    note: bill.note
  };
}

export function buildMyBillsHtml(
  drafts: BillDraft[],
  pending: PendingPayment[] = []
): string {
  const card = (draft: BillDraft) => {
    const bill = compactBill(draft);

    return `<section class="panel"><div class="panel-heading"><div><h2>${escapeHtml(bill.title)}</h2><p>${escapeHtml(bill.meta)}</p><p>${escapeHtml(bill.times)}</p></div><div class="panel-total">${escapeHtml(bill.total)}</div></div>${table(
      {
        headers: ["Name", "Amount"],
        rows: bill.people.map(line => row(line.map(escapeHtml))).join("")
      }
    )}${bill.note ? `<p>Note: ${noteHtml(bill.note)}</p>` : ""}</section>`;
  };

  return htmlDocument({
    title: "My Bills",
    theme: "navy",
    body: [
      bannerHeader(`My Bills · ${today()}`),
      ...drafts.map(card),
      ...(pending.length > 0
        ? [
            `<h2>Pending bills - Total due ${escapeHtml(totalDue(pending))}</h2>`,
            ...pending.map(payment => card(pendingDraft(payment)))
          ]
        : [])
    ].join("")
  });
}

/** Bills run one after another, like the event details in the cash distribution report. */
export function drawMyBills(
  w: PdfWriter,
  drafts: BillDraft[],
  pending: PendingPayment[] = []
): void {
  const card = (draft: BillDraft) => {
    const { people, note, ...band } = compactBill(draft);
    w.eventBand(band);
    w.table(
      [
        { header: "Name", weight: 70 },
        { header: "Amount", weight: 30, align: "right" }
      ],
      people,
      { size: 8 }
    );
    if (note) {
      w.closeUp(3); // keeps the note with its own table
      w.paragraph(`Note: ${note}`, w.colors.muted, 8);
    }
  };

  w.titleBlock(["My Bills", `Generated ${formatDateTime12()}`]);
  drafts.forEach(card);

  if (pending.length === 0) return;
  // 46 mm: the heading stays with the first pending card.
  w.heading(`Pending bills - Total due ${totalDue(pending)}`, 46);
  pending.forEach(payment => card(pendingDraft(payment)));
}

/** Writes the bill as it shows on screen. It reads nothing else and saves nothing. */
export async function exportMyBill(draft: BillDraft): Promise<void> {
  try {
    await savePdfDocument(
      `My-Bill-${fileSafe(draft.eventName)}-${draft.date || today()}.pdf`,
      "ledger",
      writer => drawMyBill(writer, draft),
      () => buildMyBillHtml(draft)
    );
  } catch (error) {
    console.error("My Bill export failed:", error);
    showToast("Unable to create the bill PDF. Please try again.");
  }
}

/** One PDF holding every picked bill. */
export async function exportMyBills(
  drafts: BillDraft[],
  label: string,
  pending: PendingPayment[] = []
): Promise<void> {
  try {
    await savePdfDocument(
      `My-Bills-${fileSafe(label)}-${today()}.pdf`,
      "ledger",
      writer => drawMyBills(writer, drafts, pending),
      () => buildMyBillsHtml(drafts, pending)
    );
  } catch (error) {
    console.error("My Bills export failed:", error);
    showToast("Unable to create the bills PDF. Please try again.");
  }
}
