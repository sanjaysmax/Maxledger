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
    total: money(draftTotal(draft))
  };
}

export function drawMyBill(
  w: PdfWriter,
  draft: BillDraft,
  title = "My Bill",
  note = ""
): void {
  const bill = billContent(draft);

  w.titleBlock([title, `Generated ${formatDateTime12()}`, note]);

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
}

function billHtml(draft: BillDraft, title = "My Bill"): string {
  const bill = billContent(draft);
  const panel = (title: string, content: string) =>
    `<section class="panel"><div class="panel-heading"><div><h2>${title}</h2></div></div>${content}</section>`;

  return [
    bannerHeader(`${title} · ${today()}`),
    ...bill.details.map(([label, value]) => panel(label, `<p>${escapeHtml(value)}</p>`)),
    panel(
      "Team Members and Individual Payments",
      table({
        headers: ["Name", "Amount"],
        rows: bill.people.map(line => row(line.map(escapeHtml))).join("")
      })
    ),
    panel("Total Bill", `<p><strong>${escapeHtml(bill.total)}</strong></p>`)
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
  members: []
});

const PENDING_TITLE = "Pending Bill";

const totalDue = (payments: PendingPayment[]): string =>
  money(sumMoney(payments.map(remainingAmount)));

export function buildMyBillHtml(
  drafts: BillDraft | BillDraft[],
  pending: PendingPayment[] = []
): string {
  return htmlDocument({
    title: "My Bill",
    theme: "navy",
    body: [
      ...[drafts].flat().map(draft => billHtml(draft)),
      ...pending.map(payment => billHtml(pendingDraft(payment), PENDING_TITLE)),
      ...(pending.length > 0
        ? [
            `<section class="panel"><p><strong>Total Due ${escapeHtml(totalDue(pending))}</strong></p></section>`
          ]
        : [])
    ].join("")
  });
}

/** Each bill starts on its own page. */
export function drawMyBills(
  w: PdfWriter,
  drafts: BillDraft[],
  pending: PendingPayment[] = []
): void {
  drafts.forEach((draft, index) => {
    if (index > 0) w.newPage();
    drawMyBill(w, draft);
  });

  pending.forEach((payment, index) => {
    if (index > 0 || drafts.length > 0) w.newPage();
    // The combined total sits on the first pending page, so it never takes a page alone.
    const note =
      index === 0 && pending.length > 1
        ? `Total due, ${pending.length} pending: ${totalDue(pending)}`
        : "";
    drawMyBill(w, pendingDraft(payment), PENDING_TITLE, note);
  });

  if (pending.length === 0) return;
  // The running header takes the last title, which would label bill pages wrongly.
  if (drafts.length + pending.length > 1) w.runningTitle = "My Bills";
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
      () => buildMyBillHtml(drafts, pending)
    );
  } catch (error) {
    console.error("My Bills export failed:", error);
    showToast("Unable to create the bills PDF. Please try again.");
  }
}
