import type { AppData } from "../../types";
import { formatTime12 } from "../money/format";
import { FREQUENCY } from "../planner/financialCalendar";
import type { SheetDefinition } from "./xlsx";

/** Records with no report of their own, so "Export all data" leaves nothing out. */
export function otherSheets(data: AppData): SheetDefinition[] {
  return [
    {
      name: "Recurring",
      headers: [
        "Name",
        "Type",
        "Amount",
        "Category",
        "Repeats",
        "Every",
        "Unit",
        "Start Date",
        "End Date",
        "Next Due Date",
        "Mode",
        "Status",
        "UPI Account",
        "Notes"
      ],
      rows: (data.recurringEntries || []).map(entry => [
        entry.name,
        entry.type === "income" ? "Income" : "Expense",
        entry.amount,
        entry.category,
        FREQUENCY[entry.frequency],
        entry.interval ?? "",
        entry.intervalUnit ?? "",
        entry.startDate,
        entry.endDate ?? "",
        entry.nextDueDate,
        entry.mode === "automatic" ? "Automatic" : "Manual",
        entry.status,
        data.accounts.find(account => account.id === entry.accountId)?.name ?? "",
        entry.notes ?? ""
      ]),
      moneyColumns: [2],
      dateColumns: [7, 8, 9]
    },
    {
      // What was typed on each bill. A blank cell follows the event.
      name: "My Bills",
      headers: [
        "Event",
        "Date",
        "Client",
        "Location",
        "In Time",
        "Out Time",
        "My Amount",
        "Member",
        "Member Amount",
        "Note"
      ],
      rows: (data.myBills || []).flatMap(bill => {
        const event = (data.cashDistributions || []).find(item => item.id === bill.id);
        const members = bill.members.length ? bill.members : [undefined];

        return members.map((member, index) => [
          bill.eventName ?? event?.eventName ?? "",
          bill.date ?? event?.eventAttendedDate ?? "",
          bill.clientName ?? event?.clientName ?? "",
          bill.location ?? event?.location ?? "",
          formatTime12(bill.inTime ?? event?.inTime),
          formatTime12(bill.outTime ?? event?.outTime),
          // Once per bill, so the column adds up.
          index === 0 ? (bill.myAmount ?? "") : "",
          member?.name ??
            event?.members.find(item => item.id === member?.id)?.memberName ??
            "",
          member?.amount ?? "",
          bill.note ?? ""
        ]);
      }),
      moneyColumns: [6, 8],
      dateColumns: [1]
    },
    {
      name: "UPI Accounts",
      headers: ["Name", "UPI ID", "Default"],
      rows: data.accounts.map(account => [
        account.name,
        account.upiId,
        account.isDefault ? "Yes" : ""
      ])
    },
    {
      name: "Clients",
      headers: ["Name"],
      rows: (data.eventClients || []).map(client => [client.name])
    }
  ];
}
