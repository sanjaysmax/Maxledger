import type { HelpTutorial } from "./helpTypes";

/** Tutorials for data safety, then settings and account. */
export const SETTINGS_TUTORIALS: HelpTutorial[] = [
  {
    id: "data-backup",
    categoryId: "data-safety",
    title: "Creating a backup",
    summary: "Keep a safe copy of your ledger.",
    whatItDoes: "A backup is a saved copy of all your data that you can restore later.",
    whyYouNeedIt:
      "If you lose or change your phone, or something is deleted by mistake, your records can come back.",
    whereToFind: "Settings tab, Backup section.",
    steps: [
      "Open Settings and choose Backup.",
      "Tap Create manual backup to save a copy in your cloud account. You must be signed in.",
      "Tap Backup data to save a backup file.",
      "Tap Export all data to Excel to get your records as a spreadsheet."
    ],
    notes: [
      "The Excel export is for reading and sharing. To restore your data later, use a cloud backup or a Backup data file.",
      "MaxLedger shows a Time for a backup reminder when your last backup is more than 30 days old. Back up now saves one straight away, and Later hides the reminder for a few days."
    ]
  },
  {
    id: "data-history",
    categoryId: "data-safety",
    title: "Backup history",
    summary: "See your cloud restore points.",
    whatItDoes:
      "Backup history lists your recent cloud backups, newest first, with the date and what each contains.",
    whyYouNeedIt: "You can pick the right point in time to go back to.",
    whereToFind: "Settings tab, Backup section, the Backup history list.",
    steps: [
      "Open Settings, then Backup, and scroll to Backup history.",
      "Each row is labelled MANUAL (you made it) or AUTO (made by the app).",
      "Each row shows the date and the number of transactions and payments it holds.",
      "Tap Refresh to reload the list."
    ],
    notes: [
      "The cards above show how many transactions, payment records and cloud backups you have.",
      "If the list does not load, check your connection and tap Refresh."
    ]
  },
  {
    id: "data-restore",
    categoryId: "data-safety",
    title: "Restoring a backup safely",
    summary: "Bring back an earlier copy of your data.",
    whatItDoes:
      "Restoring replaces what is in the app now with the contents of a backup.",
    whyYouNeedIt: "It recovers your records after a mistake or on a new phone.",
    whereToFind:
      "Settings tab, Backup section: Restore on a history row, or Restore backup for a file.",
    steps: [
      "Open Settings and choose Backup.",
      "To use a cloud backup, tap Restore on the row you want.",
      "To use a file, tap Restore backup and choose the backup file.",
      "Read the preview carefully (see the next tutorial).",
      "Tap Restore to confirm, or cancel to change nothing."
    ],
    notes: [
      "A restore replaces your current data. Anything added after the backup was made will not be there.",
      "For a cloud restore, your current data is saved as a safety backup first.",
      "Restoring from a file returns you to the Home tab when it finishes.",
      "If a backup is damaged, MaxLedger shows a message and does not restore it."
    ]
  },
  {
    id: "data-restore-preview",
    categoryId: "data-safety",
    title: "Understanding the restore preview",
    summary: "Check what a backup contains before you restore it.",
    whatItDoes:
      "Before anything is replaced, MaxLedger shows what is inside the backup and what it will replace.",
    whyYouNeedIt: "You can make sure it is the right backup before committing.",
    whereToFind: "It appears in the confirmation box after you tap Restore.",
    steps: [
      "Check the first line for the date the backup was made, if known.",
      "Read the list of what it holds: transactions, pending payments, categories and budgets. Events, team members, recurring entries and UPI accounts are listed when present.",
      "Look for a warning about damaged records that will be skipped.",
      "The last line compares with now: It replaces what you have now, with your current transaction and pending payment counts.",
      "If it looks right, tap Restore. If not, cancel."
    ],
    example:
      "A backup with 800 transactions replacing 1,200 current ones means 400 newer entries would be lost. Cancel and pick a newer backup instead.",
    notes: [
      "Damaged records are skipped, and the number skipped is shown after the restore."
    ]
  },
  {
    id: "data-security",
    categoryId: "data-safety",
    title: "How your account and data are protected",
    summary: "What the Security section tells you.",
    whatItDoes:
      "The Security section explains how your data is protected and lets you manage the app lock.",
    whyYouNeedIt:
      "You can confirm who is signed in and whether your backups are up to date.",
    whereToFind: "Settings tab, Security section.",
    steps: [
      "Open Settings and choose Security.",
      "Sign-in shows your Google account, with a Verified badge when it is verified. In guest mode there is no account, and your data stays on this phone only.",
      "Where your data lives explains that it is kept on this phone and in your cloud account, private to your sign-in.",
      "Last backup file shows how long ago you saved a backup file. You see Back up soon when it is overdue.",
      "App lock is covered in the next tutorial.",
      "Crash reports appear in the installed Android app and can be turned on or off."
    ],
    notes: [
      "Crash reports send a short error note if the app crashes so problems can be fixed."
    ]
  },
  {
    id: "data-app-lock",
    categoryId: "data-safety",
    title: "PIN and fingerprint lock",
    summary: "Ask for a PIN or fingerprint when the app opens.",
    whatItDoes:
      "App lock asks for your PIN or fingerprint when MaxLedger opens or when you return to it.",
    whyYouNeedIt:
      "Stops someone who picks up your phone from opening MaxLedger. It is a screen lock, not encryption of the data saved on the phone.",
    whereToFind: "Settings tab, Security section, App lock.",
    steps: [
      "Open Settings, then Security, and find App lock.",
      "Tap Set a PIN, enter a PIN of 4 to 6 digits and confirm it, then tap Save PIN.",
      "If your device supports it, tap Use fingerprint and scan to turn it on.",
      "Under Lock the app, choose Immediately, After 1 minute, After 5 minutes or After 15 minutes.",
      "Use Change PIN to pick a new PIN, or Turn off to remove the lock."
    ],
    notes: [
      "Fingerprint appears only on devices that support it and have a fingerprint set up in the phone's settings.",
      "You can use a fingerprint only, with no PIN, or both.",
      "After too many wrong PIN tries you must wait. The wait grows from 30 seconds up to 10 minutes.",
      "Turning the lock off asks for your current PIN or fingerprint.",
      "If you forget your PIN, the lock screen offers a way out that signs you out and turns the lock off. If you are signed in, your data stays in your cloud account. If you are a guest, the guest ledger on the phone is erased first, because a guest has no account to protect it, and you return to the sign-in screen."
    ]
  },

  // ---------------------------------------------------------------- Settings and Account
  {
    id: "settings-overview",
    categoryId: "settings-account",
    title: "What each Settings section does",
    summary: "A quick tour of Settings.",
    whatItDoes:
      "Settings brings backup, reminders, security and your account into one place.",
    whyYouNeedIt:
      "You know where to go when you need to protect your data or change how MaxLedger behaves.",
    whereToFind: "Settings tab.",
    steps: [
      "Help & Tutorials at the top opens this Help Center.",
      "Backup shows your cloud storage use, creates backups and restores them.",
      "Reminders sets up notifications. It appears only in the installed Android app.",
      "Security shows how your data is protected and manages the app lock.",
      "Account shows who is signed in and lets you sign out or delete the account. In guest mode it shows Guest, with a Sign in with Google button."
    ],
    notes: ["Tap a section name to switch between them."]
  },
  {
    id: "settings-account",
    categoryId: "settings-account",
    title: "Account settings",
    summary: "Sign out or delete your account.",
    whatItDoes:
      "Shows the Google account you are signed in with and offers Sign out and Delete account.",
    whyYouNeedIt: "You can switch accounts or remove your data completely.",
    whereToFind: "Settings tab, Account section.",
    steps: [
      "Open Settings and choose Account.",
      "Tap Sign out and confirm. Your data stays saved in the cloud and on this device.",
      "To remove everything, tap Delete account.",
      "Read the warning and tap Continue, then confirm again.",
      "Sign in with Google once more when asked to confirm it is you."
    ],
    notes: [
      "Delete account permanently removes your transactions, pending payments, budgets, events, every cloud backup and the copy on this device. It cannot be undone.",
      "Save a backup file first if you may want the data again.",
      "If you cancel the Google sign-in, nothing is deleted.",
      "In guest mode, Account shows Guest and a Sign in with Google button. Sign out and Delete account appear only once you are signed in."
    ]
  },
  {
    id: "settings-reminders",
    categoryId: "settings-account",
    title: "Reminder settings",
    summary: "Get notifications for payments and recurring entries.",
    whatItDoes:
      "Reminders send phone notifications for payments that are due and recurring entries that are due or waiting.",
    whyYouNeedIt: "You follow up on time without checking the app every day.",
    whereToFind:
      "Settings tab, Reminders section. It is available only in the installed Android app.",
    steps: [
      "Open Settings and choose Reminders.",
      "Under Payment reminders, tap Turn on. You get a notification at 9 AM on the due date and again the next morning if the payment is still unpaid.",
      "Under Recurring entry reminders, tap Turn on. You are notified at 9 AM on the due date, and the next morning if it is still waiting.",
      "Choose Also remind me: Only on the due date, 1 day before or 3 days before.",
      "Tap Turn off to stop either kind."
    ],
    notes: [
      "If notifications are blocked, allow them for MaxLedger in your phone's app settings and try again.",
      "Open the app now and then so reminders stay up to date.",
      "Automatic recurring entries are added when you open the app."
    ]
  },
  {
    id: "settings-storage",
    categoryId: "settings-account",
    title: "Storage information",
    summary: "See how full your cloud storage is.",
    whatItDoes:
      "The Cloud storage card shows how much of the cloud limit your data uses.",
    whyYouNeedIt: "It warns you before syncing could stop.",
    whereToFind: "Settings tab, Backup section, at the top.",
    steps: [
      "Open Settings and choose Backup.",
      "Read the Cloud storage line, which shows the amount used, the limit and a percentage.",
      "Watch the bar. A note appears when it is getting full or almost full."
    ],
    notes: [
      "When almost full, cloud sync stops at 20 MB. Export a backup and remove old entries before then.",
      "Nothing is shown until your usage has been measured."
    ]
  }
];
