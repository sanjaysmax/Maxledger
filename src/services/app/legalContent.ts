export type LegalDocId = "privacy" | "terms";

export interface LegalSection {
  heading: string;
  /** Paragraphs. A string starting with "- " is shown as a list item. */
  body: string[];
}

export interface LegalDoc {
  id: LegalDocId;
  title: string;
  tab: string;
  sections: LegalSection[];
}

export const LEGAL_UPDATED = "27 December 2026";

export const PRIVACY: LegalDoc = {
  id: "privacy",
  title: "Privacy Policy",
  tab: "Privacy",
  sections: [
    {
      heading: "Who we are",
      body: [
        "MaxLedger is a personal and small-business ledger app made by Sanjay S. This policy explains what the app stores, where, and what you can do about it."
      ]
    },
    {
      heading: "What MaxLedger stores",
      body: [
        "- Your ledger: transactions, categories, budgets, pending payments, recurring entries, events, clients, team members and cash distributions. You type this in. It is your data.",
        "- Your Google account name and email, only if you sign in with Google.",
        "- A welcome email, only the first time a Google account signs in: one email to the address on your Google sign-in, using your first name. We keep a record that it was sent (your account id and the time) so it is not sent twice. It is never marketing and never goes to anyone else.",
        "- Problem reports you send: your email, the report type, your message and the platform (for example Android).",
        "- Crash reports, in the installed app only, on by default (you can turn them off in Settings): a cleaned error message and the code location. They never contain your ledger data or your user id.",
        "- App settings on your phone: app lock, reminder times, motion and crash-report choices."
      ]
    },
    {
      heading: "Where it is stored",
      body: [
        "- Guest mode: your ledger stays on this device only. Nothing is sent to the cloud.",
        "- Signed in: your ledger is also saved to our cloud database (Supabase), together with your manual and automatic backups. Only your own account can read your rows.",
        "- Sign-in is handled by Google and Firebase Authentication. Crash reports go to Firebase Crashlytics (Google).",
        "- The welcome email is sent through Gmail (Google) by a Supabase Edge Function, so Google handles the message, your address and your first name.",
        "- Your cloud ledger is protected in transit and by access rules. It is not end-to-end encrypted, so the developer, as the database administrator, could technically open it. The developer does not do this except to fix a fault you report."
      ]
    },
    {
      heading: "How we use it",
      body: [
        "Only to run the app: show your ledger, sync and back it up, sign you in, send the one welcome email, fix bugs and answer problem reports. We do not sell your data, show ads, or build profiles. MaxLedger has no analytics or advertising tools."
      ]
    },
    {
      heading: "App lock, biometrics and notifications",
      body: [
        "App lock and fingerprint or face unlock are checked by your phone. MaxLedger never receives your fingerprint or face data. Payment, recurring and planner reminders are scheduled on your phone and are not sent through our servers.",
        "The app lock is a screen lock: it stops someone opening the app, but it does not encrypt the ledger stored on your phone, so keep your phone's own screen lock on."
      ]
    },
    {
      heading: "Exports and sharing",
      body: [
        "Excel, CSV, PDF and backup files you create are saved to your phone or sent to the app you choose in the share sheet. After that, they are outside MaxLedger. Keep them safe."
      ]
    },
    {
      heading: "Your choices",
      body: [
        "- Turn crash reports off in Settings.",
        "- Use guest mode to keep everything on your device.",
        "- Export or back up your data any time in Settings > Backup.",
        "- Delete your account in Settings > Account. This permanently removes your cloud ledger, all cloud backups, your sign-in account and the copy on this device. It cannot be undone.",
        "- Problem reports are kept after you delete your account. They are no longer linked to your account, but they still contain the email you sent them with. To have a report removed, email maxledgerofficial@gmail.com."
      ]
    },
    {
      heading: "Children",
      body: ["MaxLedger is not meant for anyone under 18."]
    },
    {
      heading: "Contact",
      body: [
        "Questions, data requests or complaints about privacy: maxledgerofficial@gmail.com."
      ]
    },
    {
      heading: "Changes",
      body: [
        "If we change this policy, the new version appears in the app with a new date. Using the app after that means you accept the change."
      ]
    }
  ]
};

export const TERMS: LegalDoc = {
  id: "terms",
  title: "Terms & Conditions",
  tab: "Terms",
  sections: [
    {
      heading: "Agreement",
      body: [
        "By using MaxLedger you agree to these terms and to the Privacy Policy. If you do not agree, please do not use the app."
      ]
    },
    {
      heading: "What the app is",
      body: [
        "MaxLedger is a record-keeping tool. It is not accounting, tax, legal or financial advice. Totals, forecasts, insights and reports are calculated from what you enter. Check them before you rely on them."
      ]
    },
    {
      heading: "Your account and data",
      body: [
        "- You are responsible for the accuracy of what you enter and for keeping your phone and Google account secure.",
        "- You own your data. You give us permission only to store and process it to run the app.",
        "- Guest data lives only on your device. If you uninstall the app or clear its data, it is lost. Make backups."
      ]
    },
    {
      heading: "Use it fairly",
      body: [
        "- Do not break the law, attack or overload the service, or try to reach other people's data.",
        "- Do not send abusive or false problem reports, or reverse-engineer the app except where the law allows it.",
        "- We may limit or stop access if the service is misused."
      ]
    },
    {
      heading: "Availability and backups",
      body: [
        "The app and cloud sync are provided free, as they are. They may be slow, change, or stop working. Cloud backup is a convenience, not a guarantee. Keep your own backup file for important records."
      ]
    },
    {
      heading: "No warranty, limited liability",
      body: [
        "MaxLedger is provided as is, without promises that it is error-free or always available. To the extent the law allows, the developer is not liable for lost data, lost income or any indirect loss from using the app. If a court says we are liable, the total is limited to the amount you paid for the app, which is zero if it is free."
      ]
    },
    {
      heading: "Ending use",
      body: [
        "You can stop using MaxLedger and delete your account at any time in Settings > Account."
      ]
    },
    {
      heading: "Changes and law",
      body: [
        "We may update these terms. The new version appears in the app with a new date, and using the app after that means you accept it. These terms are governed by the laws of India."
      ]
    },
    {
      heading: "Contact",
      body: ["Questions about these terms: maxledgerofficial@gmail.com."]
    }
  ]
};

export const LEGAL_DOCS: Record<LegalDocId, LegalDoc> = {
  privacy: PRIVACY,
  terms: TERMS
};
