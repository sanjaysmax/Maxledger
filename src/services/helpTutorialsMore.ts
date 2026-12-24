import type { HelpTutorial } from "./helpTypes";

/** Tutorials for cash distribution, budgets, recurring entries, categories and analytics. */
export const MORE_TUTORIALS: HelpTutorial[] = [
  {
    id: "dist-create-event",
    categoryId: "cash-distribution",
    title: "Creating an event",
    summary: "Record an event with its date, place and timings.",
    whatItDoes:
      "An event is a job or occasion where money is shared with your team. It stores the event details and what each team member is owed.",
    whyYouNeedIt:
      "You always know which events are fully paid, which still owe money, and to whom.",
    whereToFind: "Distribution tab, the + New Event button.",
    steps: [
      "Open the Distribution tab and tap + New Event.",
      "Enter the Event Name.",
      "Choose the Event Date. This is required.",
      "Optional: enter the Location.",
      "Optional: pick a Category such as a type of event. Choose + Custom category… to type a new one.",
      "Optional: set the In Time and Out Time.",
      "Optional: add Notes.",
      "Choose the allocation method and team members (see the next tutorial), then tap Save Event."
    ],
    example:
      "A wedding on 14 December at a hall in your city, with In Time 6:00 PM and Out Time 11:00 PM, filed under a Wedding category.",
    notes: [
      "Event name, date and at least one team member are required.",
      "If you choose a custom category, you must type a name for it.",
      "Tap Cancel to close the form without saving."
    ]
  },
  {
    id: "dist-allocation-team",
    categoryId: "cash-distribution",
    title: "Allocation method and team members",
    summary: "Decide who is paid and how much each person gets.",
    whatItDoes:
      "While creating an event you pick the team members who took part and choose how their shares are worked out.",
    whyYouNeedIt:
      "It fixes what each person is owed, so later payments can be tracked against it.",
    whereToFind:
      "Inside the New Event form, under Allocation Method and Select Team Members.",
    steps: [
      "Choose Equal Split or Custom Amount under Allocation Method.",
      "For Equal Split, enter the Total Amount. It is divided evenly between the selected members.",
      "For Custom Amount, tick each member and type an Allocation ₹ beside their name. The Optional Total is only a check.",
      "Tick the team members who took part. Use Search Members to find a name.",
      "To add someone new, type a name under Add Team Member and tap Add, then tick them.",
      "Tap Save Event."
    ],
    example:
      "Equal Split of ₹10,000 between 3 members gives ₹3,333.33 each, with the leftover paisa added to the first selected member so the total stays ₹10,000.",
    notes: [
      "With Custom Amount, if you enter an Optional Total, the allocations must add up to it or the event will not save.",
      "Every selected member needs an allocation above 0 in Custom Amount mode.",
      "The same team member name cannot be added twice."
    ]
  },
  {
    id: "dist-record-payments",
    categoryId: "cash-distribution",
    title: "Recording team payments",
    summary: "Mark money as paid to a team member, in parts or in full.",
    whatItDoes:
      "A payment records an amount you have paid to one team member for an event, with the date and an optional note.",
    whyYouNeedIt:
      "Each person's Paid and Pending amounts stay correct, and you have proof of every payout.",
    whereToFind:
      "Distribution tab, Event History. Tap Pay on a member, or View Details to see everyone.",
    steps: [
      "Find the event in Event History. Members who are still owed appear with a Pay button.",
      "Tap Pay beside the member. The Record Payment form opens with their pending amount filled in.",
      "Change the Amount (₹) if you are paying only part of it.",
      "Set the Payment Date and add an optional Payment Note / Reference.",
      "Save the payment. The member's status becomes Partially paid or Fully paid.",
      "To pay everyone, tap Pay All Pending on the event and confirm."
    ],
    example:
      "A member is owed ₹3,000. Pay ₹1,000 today and the remaining ₹2,000 next week. Both payments are listed under their name.",
    notes: [
      "A payment cannot be more than the amount still pending.",
      "Pay All Pending only records the payments in MaxLedger. It does not transfer any money.",
      "Open View Details to see each member's payment history. Receipt PDF creates a receipt for that payment.",
      "Delete on a payment removes it straight away, with a short Undo option."
    ]
  },
  {
    id: "dist-history",
    categoryId: "cash-distribution",
    title: "Event history, filters and changes",
    summary: "Find past events and edit, copy or delete them.",
    whatItDoes:
      "Event History lists every event with its allocated, paid and pending amounts and a progress bar.",
    whyYouNeedIt:
      "You can quickly check which events still have money pending and fix mistakes.",
    whereToFind: "Distribution tab, Event History section.",
    steps: [
      "The cards at the top show Total Allocated, Total Paid, Total Pending and the Collected percentage.",
      "Type in the search box to find an event by name, location, category or member.",
      "Tap Filters to filter by event date, payment status, team member or category, and to sort by newest, oldest, highest pending or highest paid.",
      "Active filters appear as chips. Tap a chip to remove that filter.",
      "Tap View Details on an event to see its notes, every member and their payments.",
      "Tap More to Edit, Duplicate, create an Event Receipt PDF or Team List PDF, or Delete the event."
    ],
    notes: [
      "Duplicate makes a copy named with (Copy) and starts every member with no payments.",
      "Deleting an event has no confirmation box. An Undo option appears for a few seconds.",
      "When you edit an event, payments already recorded for members who stay in it are kept."
    ]
  },
  {
    id: "dist-reports-export",
    categoryId: "cash-distribution",
    title: "Reports and exporting",
    summary: "See team and period totals and export your events.",
    whatItDoes:
      "Reports & Analytics summarises payouts, and the Export section saves event information as a file.",
    whyYouNeedIt:
      "You can review how much each person has been paid, share records and keep copies outside the app.",
    whereToFind:
      "Distribution tab. Reports & Analytics and Export are further down the page. The Export button at the top jumps to Export.",
    steps: [
      "In Reports & Analytics, tap Team Reports to see each member's totals. Use the search box to find someone.",
      "Tap Period Summary and choose Day, Month, Year or Custom range to see totals for that time.",
      "To export, scroll to Export (or tap Export at the top).",
      "Choose All events, By category or By team member, then pick a Period: All time, Day, Month, Year or Custom range.",
      "Tap Export Excel, Export PDF or Export CSV."
    ],
    notes: [
      "Exports include only the events that match the options you chose.",
      "For one event or one payment, use Event Receipt PDF in More, or Receipt PDF in View Details.",
      "Team List PDF in More lists only the names of the people on the event, with no amounts. Use it to share who attended.",
      "In both event PDFs, the dark banner at the top shows the report title and when it was generated. The date, in and out times, location and category are in an Event details section just below it."
    ]
  },
  {
    id: "dist-team-categories",
    categoryId: "cash-distribution",
    title: "Managing team members and categories",
    summary: "Rename or remove people and event categories.",
    whatItDoes:
      "Team Management and Category Management keep the lists you pick from when creating events.",
    whyYouNeedIt: "Clean lists make events quicker to create and reports easier to read.",
    whereToFind:
      "Distribution tab, near the bottom: Team Management and Category Management.",
    steps: [
      "Under Team Management, use Search Team Members to find a name.",
      "Tap Edit to rename a member, or Delete to remove them from the list.",
      "Under Category Management, type a name and tap Add to create an event category.",
      "Use Search Categories, then Edit or Delete to change the list."
    ],
    notes: [
      "Deleting a team member asks you to confirm. Their existing event history remains.",
      "Names must be unique, so a name that already exists is refused.",
      "These are event categories for Cash Distribution. Income and expense categories are managed on the Categories tab."
    ]
  },

  // ---------------------------------------------------------------- Budgets
  {
    id: "budget-create",
    categoryId: "budgets",
    title: "Creating a monthly budget",
    summary: "Set a spending limit for a month.",
    whatItDoes:
      "A budget is the most you plan to spend in one month, either overall or for one expense category.",
    whyYouNeedIt: "You can see how much of your limit is used before the month ends.",
    whereToFind: "Budgets tab, the Set a budget button.",
    steps: [
      "Open the Budgets tab. Use the arrows or Select month to choose the month.",
      "Tap Set a budget.",
      "Under Budget category, choose Overall monthly budget or one of your expense categories.",
      "Enter the Budget amount (₹).",
      "Tap Save budget."
    ],
    example:
      "Set an Overall monthly budget of ₹30,000, and a Food budget of ₹6,000 for the same month.",
    notes: [
      "Only expense categories can have a budget. Add one on the Categories tab first if it is missing.",
      "Budgets belong to a month. Each month needs its own.",
      "Saving again for the same category and month updates its amount instead of adding a second one."
    ]
  },
  {
    id: "budget-usage",
    categoryId: "budgets",
    title: "Understanding budget usage",
    summary: "Read the progress bars and statuses.",
    whatItDoes:
      "The top card shows your total spending for the month, and each budget shows how much of it is used.",
    whyYouNeedIt: "You can spot categories running out of room and slow down in time.",
    whereToFind: "Budgets tab, the summary card and the list below it.",
    steps: [
      "The top card shows Total spending for the month and the percentage of your budget used.",
      "Each budget card shows the amount spent, the budget amount, the percentage and either how much remains or how much you are over.",
      "The status reads On track, Near limit or Over budget.",
      "Use the chips under the search box to show only All, On track, Near limit or Over budget budgets.",
      "Search by category name to find a budget quickly."
    ],
    notes: [
      "Near limit means 80% or more of the budget is used. Over budget means you have spent more than the budget.",
      "Spending is your expense transactions for that month in the same category. An Overall budget counts all expenses.",
      "If you have an Overall budget, the top card uses it. Otherwise it adds up your category budgets.",
      "Over-budget items are listed first."
    ]
  },
  {
    id: "budget-edit-remove",
    categoryId: "budgets",
    title: "Editing and removing budgets",
    summary: "Change a limit or delete a budget.",
    whatItDoes:
      "You can change a budget's amount at any time, or remove a budget you no longer want.",
    whyYouNeedIt: "Your limits can follow your real life as it changes.",
    whereToFind: "Budgets tab, the pencil and bin icons on each budget card.",
    steps: [
      "Tap the pencil icon on a budget. The form opens with its category and amount.",
      "Change the amount and tap Save budget.",
      "To remove a budget, tap the bin icon and confirm Remove."
    ],
    notes: [
      "Removing a budget does not delete any transactions.",
      "A category with budgets cannot be deleted or turned into an income category until those budgets are removed."
    ]
  },

  // ---------------------------------------------------------------- Recurring Entries
  {
    id: "recurring-create",
    categoryId: "recurring-entries",
    title: "Creating a recurring entry",
    summary: "Set up rent, salary or any repeating amount once.",
    whatItDoes:
      "A recurring entry repeats an income or expense on a schedule, so you do not have to type it every time.",
    whyYouNeedIt: "Regular amounts such as rent or salary are never forgotten.",
    whereToFind:
      "Budgets tab, in the Recurring entries section below the budgets. Tap Add recurring entry.",
    steps: [
      "Open the Budgets tab and scroll to Recurring entries. Tap Add recurring entry.",
      "Enter an Entry name, for example House rent.",
      "Choose whether it is an Expense or Income.",
      "Enter the Amount (₹) and choose a Category.",
      "Optional: choose a UPI account if you have added one.",
      "Under Repeats, choose Daily, Weekly, Monthly, Quarterly, Half-yearly, Yearly or Custom interval. For Custom, set Repeat every and the Unit (days, weeks, months or years).",
      "Set the Start date and, if you want it to stop, an End date.",
      "Under When it is due, choose Ask me to confirm or Add automatically.",
      "Optional: add Notes, then tap Save recurring entry."
    ],
    example: "Rent of ₹12,000 repeating Monthly from the 1st, set to Ask me to confirm.",
    notes: [
      "Saving only stores the schedule. Nothing counts as income or expense until a real transaction is created from it.",
      "A start date in the past creates the missed transactions for automatic entries, or lists them for you to confirm.",
      "The end date cannot be before the start date.",
      "The Expected income / month and Expected expenses / month figures are planned averages and are not part of your real totals."
    ]
  },
  {
    id: "recurring-confirm",
    categoryId: "recurring-entries",
    title: "Entries waiting for confirmation",
    summary: "Add or skip each due occurrence.",
    whatItDoes:
      "Entries set to Ask me to confirm appear in a Waiting for you list when they are due.",
    whyYouNeedIt:
      "You decide whether each occurrence really happened before it affects your balance.",
    whereToFind:
      "Budgets tab, Recurring entries. A small number on the Budgets tab shows how many are waiting.",
    steps: [
      "Open the Budgets tab and look for the Waiting for you list.",
      "Each row shows the entry name, due date and amount.",
      "Tap Add to create the transaction for that date.",
      "Tap Skip to ignore that occurrence. No transaction is created.",
      "The Upcoming list shows what is due in the next few days."
    ],
    notes: [
      "If several occurrences are due, the row says how many more come after this one.",
      "Entries set to Add automatically create their transactions when due and do not wait for you."
    ]
  },
  {
    id: "recurring-manage",
    categoryId: "recurring-entries",
    title: "Pausing, resuming and changing entries",
    summary: "Stop an entry for a while or remove it.",
    whatItDoes:
      "You can pause an entry, resume it later, edit its schedule or delete it.",
    whyYouNeedIt: "Real life changes, such as a holiday or a cancelled subscription.",
    whereToFind: "Budgets tab, Recurring entries list.",
    steps: [
      "Use the chips to show All, Active, Paused or Completed entries, or search by name, category or notes.",
      "Tap Pause on an entry to stop it from creating or asking for transactions.",
      "Tap Resume to start it again.",
      "Tap Edit to change the entry, then Save changes.",
      "Tap Delete and confirm to remove the entry."
    ],
    notes: [
      "Dates missed while an entry was paused are skipped on Resume. The next due date is the first one from today.",
      "Changing the schedule recalculates the next due date from today.",
      "Deleting an entry keeps the transactions already created from it.",
      "An entry becomes Completed after its end date."
    ]
  },

  // ---------------------------------------------------------------- Categories
  {
    id: "category-create",
    categoryId: "categories",
    title: "Creating categories",
    summary: "Add income and expense categories.",
    whatItDoes:
      "Categories group your transactions, for example Food, Travel or Freelance.",
    whyYouNeedIt: "They make your lists, budgets and analytics meaningful.",
    whereToFind: "Categories tab.",
    steps: [
      "Open the Categories tab.",
      "Choose the Expense or Income tab. The number beside each shows how many categories match.",
      "Tap Add expense category or Add income category.",
      "Enter the Category name and check the Category type.",
      "Pick a Colour.",
      "Tap Add category."
    ],
    notes: [
      "Names must be unique within a type, ignoring capital letters. An income and an expense category may share a name.",
      "Use Search categories to find one in a long list."
    ]
  },
  {
    id: "category-sub",
    categoryId: "categories",
    title: "Sub categories",
    summary: "Group related categories under one main category.",
    whatItDoes:
      "A sub category sits under a main category, for example Sunscreen and Facewash under Skincare. In the list, sub categories are indented under their main category with a green guide line.",
    whyYouNeedIt:
      "Your analytics can show a total for the main category and a split by sub category.",
    whereToFind: "Categories tab, in the add or edit form.",
    steps: [
      "Tap Add expense category (or income) and enter a name.",
      "To make it a sub category, choose a Main category. Leave it as None to create a main category.",
      "To add several at once, type names under Sub categories and tap the plus button.",
      "To move categories you already have, pick them under Move existing categories under this one.",
      "Tap Add category or Save changes."
    ],
    notes: [
      "A main category that has sub categories is only a heading. New entries use its sub categories.",
      "Its row shows the transaction total and how many sub categories it has. Older entries on the heading are noted under it.",
      "A category that has sub categories cannot itself become a sub category.",
      "A sub category used by transactions cannot be deleted until you change those transactions."
    ]
  },
  {
    id: "category-edit-delete",
    categoryId: "categories",
    title: "Editing and deleting categories",
    summary: "Rename, recolour or remove a category safely.",
    whatItDoes:
      "You can rename a category or change its colour, and delete categories you no longer need.",
    whyYouNeedIt: "It keeps your lists tidy without losing history.",
    whereToFind: "Categories tab, the pencil and bin icons on each row.",
    steps: [
      "Tap the pencil icon on a category, change its name or colour and tap Save changes.",
      "To delete, tap the bin icon and confirm Delete."
    ],
    notes: [
      "Renaming a category also updates the transactions and expense budgets that use it.",
      "A category used by transactions cannot be deleted. Change those transactions to another category first.",
      "A category with budgets cannot be deleted until those budgets are removed in Budgets.",
      "Changing a category from expense to income asks you to confirm if transactions use it."
    ]
  },

  // ---------------------------------------------------------------- Analytics
  {
    id: "analytics-period",
    categoryId: "analytics",
    title: "Choosing a reporting period",
    summary: "Look at a month, a year or your own dates.",
    whatItDoes: "Everything on the Analytics tab follows the report period you choose.",
    whyYouNeedIt:
      "You can compare this month with a busy season, or check a whole year, without any maths.",
    whereToFind: "Analytics tab, the Report period card at the top.",
    steps: [
      "Open the Analytics tab.",
      "Tap Monthly, Yearly or Custom.",
      "For Monthly, use the arrows to move between months.",
      "For Yearly, pick the year.",
      "For Custom, set the From and To dates."
    ],
    notes: [
      "If the From date is after the To date you will see Check your date range, and exports are switched off until you fix it.",
      "Spending insights appear only in Monthly view."
    ]
  },
  {
    id: "analytics-summary",
    categoryId: "analytics",
    title: "Income, expenses and savings",
    summary: "Read the main summary card.",
    whatItDoes:
      "The top card shows your Net savings for the period, which is income minus expenses, and how much you earned and spent.",
    whyYouNeedIt: "It tells you at a glance whether you kept more than you spent.",
    whereToFind: "Analytics tab, the large card under Report period.",
    steps: [
      "Read the Net savings figure. A negative figure means you spent more than you earned.",
      "The bar and the line below it show the share of income you saved, such as Saving 20.0% of income.",
      "Income and Expenses below show the two totals.",
      "In Yearly view, the Yearly summary shows yearly income, expenses and net savings."
    ],
    example:
      "Income ₹50,000 and expenses ₹38,000 gives Net savings of ₹12,000, which is 24% of income.",
    notes: ["If there is no income in the period, the savings percentage is not shown."]
  },
  {
    id: "analytics-insights",
    categoryId: "analytics",
    title: "Reading spending insights",
    summary: "See changes from last month and a month-end forecast.",
    whatItDoes:
      "Spending insights compare the month you picked with the month before it.",
    whyYouNeedIt: "You can see what changed and which categories pushed spending up.",
    whereToFind: "Analytics tab, Monthly view, the Spending insights card.",
    steps: [
      "Choose Monthly. The card says which month it is compared with.",
      "Income, Expenses and Net savings each show how much they changed.",
      "Biggest increases lists the categories that cost more than last month.",
      "For the current month, Month-end forecast shows the balance you can expect on the last day."
    ],
    notes: [
      "The forecast takes today's balance and subtracts your typical daily spending for the days left. New income is not included.",
      "In the first few days of a month the forecast is marked as early because there is little data.",
      "The card appears only when the month has data. Forecasts are estimates, not promises."
    ]
  },
  {
    id: "analytics-charts-export",
    categoryId: "analytics",
    title: "Charts, breakdown and exporting",
    summary: "Understand the charts and save a report.",
    whatItDoes:
      "The charts show your income and expenses over time and where your spending goes.",
    whyYouNeedIt:
      "Patterns are easier to see in a picture, and exports help you share or keep records.",
    whereToFind: "Analytics tab, below the summary cards.",
    steps: [
      "Income vs expenses shows the last 6 months in Monthly view, or each month of the year in Yearly view.",
      "Income insights shows your entries, average and largest income, with an Income sources chart. Each source has its own shade of green and the list beneath gives its share and amount.",
      "Spending breakdown shows each expense category with its share of the total spent, in red, with sub categories listed under their main category.",
      "To export, choose a category (or All categories) in the report card.",
      "Tap PDF, Excel or CSV."
    ],
    notes: [
      "A chart shows an empty message when the period has no data.",
      "Exports include only the transactions in the chosen period and category. You will see how many are included above the buttons.",
      "The PDF report also shows payments still to be collected."
    ]
  }

  // ---------------------------------------------------------------- Data Safety and Security
];
