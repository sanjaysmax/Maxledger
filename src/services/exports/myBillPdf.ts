import { draftTotal, type BillDraft } from "../cash/myBills";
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
    draft.date && formatDate(draft.date),
    draft.inTime && `In: ${formatTime12(draft.inTime)}`,
    draft.outTime && `Out: ${formatTime12(draft.outTime)}`
  ]
    .filter(Boolean)
    .join("   ");

  return {
    details: [
      ["Client Name", draft.clientName.trim() || BLANK],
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

export function drawMyBill(w: PdfWriter, draft: BillDraft): void {
  const bill = billContent(draft);

  w.titleBlock(["My Bill", `Generated ${formatDateTime12()}`]);

  for (const [label, value] of bill.details) {
    w.heading(label);
    w.table([{ header: "", weight: 1 }], [[value]], { header: false, size: 11 });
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
    panel("Total Bill", `<p><strong>${escapeHtml(bill.total)}</strong></p>`)
  ].join("");
}

export function buildMyBillHtml(...drafts: BillDraft[]): string {
  return htmlDocument({
    title: "My Bill",
    theme: "navy",
    body: drafts.map(billHtml).join("")
  });
}

/** Each bill starts on its own page. */
export function drawMyBills(w: PdfWriter, drafts: BillDraft[]): void {
  drafts.forEach((draft, index) => {
    if (index > 0) w.newPage();
    drawMyBill(w, draft);
  });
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
export async function exportMyBills(drafts: BillDraft[], label: string): Promise<void> {
  try {
    await savePdfDocument(
      `My-Bills-${fileSafe(label)}-${today()}.pdf`,
      "ledger",
      writer => drawMyBills(writer, drafts),
      () => buildMyBillHtml(...drafts)
    );
  } catch (error) {
    console.error("My Bills export failed:", error);
    showToast("Unable to create the bills PDF. Please try again.");
  }
}
