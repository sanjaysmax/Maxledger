// Sends the one-time welcome email to a person who has just signed in with
// Google for the first time. Called by the app right after sign-in.
//
// Safety rules (the app cannot be trusted to call this correctly):
//  - Needs a valid sign-in token. The email goes ONLY to the address on that
//    token, never to an address the caller supplies.
//  - Only for accounts created in the last 15 minutes, and only once per
//    account (public.welcome_emails has one row per user).
//
// The email is sent through Gmail (free), from the MaxLedger Gmail address.
// Settings are read from Edge Function secrets first, then from Supabase Vault
// (via public.welcome_email_config):
//   GMAIL_USER / gmail_user                   the Gmail address that sends
//   GMAIL_APP_PASSWORD / gmail_app_password   a Google "App password" (NOT the
//                                             normal Gmail password)
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const FRESH_MS = 15 * 60 * 1000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" }
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const STEPS: Array<{ title: string; body: string }> = [
  {
    title: "Add your first transaction",
    body: "Tap Income or Expense on the Home screen. Type the amount first, then pick a category."
  },
  {
    title: "Give your spending a plan",
    body: "Set up categories and a monthly budget for each, and see how much is left."
  },
  {
    title: "Track what people owe you",
    body: "Note pending payments, record part payments, and see what is still outstanding."
  },
  {
    title: "Back up your ledger",
    body: "It is saved on your phone and synced to your account. Create and restore backups any time."
  },
  {
    title: "Export when you need it",
    body: "Send your records to Excel or PDF for tax time, your accountant or your own files."
  }
];

// A few example ledger lines, shown as a sample. Amounts are in whole rupees.
const SAMPLE: Array<{ label: string; amount: number }> = [
  { label: "Salary", amount: 45000 },
  { label: "Rent", amount: -12000 },
  { label: "Groceries", amount: -2340 }
];

const LOGO_CID = "maxledger-logo";

const INK = "#0b120f";
const GREEN = "#1db777";
const GREEN_DARK = "#0f8f5a";
const TEXT = "#14201a";
const MUTED = "#5b6b63";
const RULE = "#dbe5df";
const RED = "#c2410c";
const SANS = "Arial,Helvetica,sans-serif";
const MONO = "'Courier New',Courier,monospace";

function rupees(value: number): string {
  const sign = value < 0 ? "\u2212" : "+";

  return `${sign}\u20B9${Math.abs(value).toLocaleString("en-IN")}`;
}

function buildHtml(firstName: string | null): string {
  const name = firstName ? escapeHtml(firstName) : null;
  const headline = name ? `Your ledger is open, ${name}.` : "Your ledger is open.";
  const balance = SAMPLE.reduce((sum, line) => sum + line.amount, 0);

  const sampleRows = SAMPLE.map(
    line => `
          <tr>
            <td style="padding:10px 0;border-bottom:1px solid ${RULE};font:400 15px ${SANS};color:${TEXT};">${escapeHtml(line.label)}</td>
            <td align="right" style="padding:10px 0;border-bottom:1px solid ${RULE};font:700 15px ${MONO};color:${line.amount < 0 ? RED : GREEN_DARK};">${rupees(line.amount)}</td>
          </tr>`
  ).join("");

  const stepRows = STEPS.map(
    (step, index) => `
          <tr>
            <td width="36" valign="top" style="padding:16px 0;border-top:1px solid ${RULE};font:700 18px ${MONO};color:${GREEN_DARK};">${index + 1}</td>
            <td valign="top" style="padding:16px 0;border-top:1px solid ${RULE};">
              <div style="font:700 16px ${SANS};color:${TEXT};line-height:1.35;">${escapeHtml(step.title)}</div>
              <div style="font:400 14px ${SANS};color:${MUTED};line-height:1.55;margin-top:3px;">${escapeHtml(step.body)}</div>
            </td>
          </tr>`
  ).join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Welcome to MaxLedger</title>
</head>
<body style="margin:0;padding:0;background:#edf2ef;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#edf2ef;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ${RULE};">

      <tr><td style="background:${INK};padding:28px 28px 30px 28px;">
        <table role="presentation" cellpadding="0" cellspacing="0">
          <tr>
            <td valign="middle" style="padding-right:12px;">
              <img src="cid:${LOGO_CID}" width="52" height="52" alt="MaxLedger" style="display:block;border:1px solid #2a3a32;border-radius:12px;">
            </td>
            <td valign="middle" style="font:700 20px ${SANS};color:#ffffff;letter-spacing:.2px;">MaxLedger</td>
          </tr>
        </table>
        <h1 style="margin:26px 0 0 0;font:700 32px/1.15 ${SANS};color:#ffffff;">${headline}</h1>
        <p style="margin:14px 0 0 0;font:400 16px/1.6 ${SANS};color:#b9c9c0;">Income, expenses, budgets and pending payments now sit in one place, saved on your phone and synced to your account.</p>
        <div style="height:4px;width:56px;background:${GREEN};border-radius:2px;margin-top:24px;"></div>
      </td></tr>

      <tr><td style="padding:30px 28px 6px 28px;">
        <div style="font:700 18px ${SANS};color:${TEXT};">Here is how a ledger reads</div>
        <p style="margin:6px 0 14px 0;font:400 14px/1.5 ${SANS};color:${MUTED};">Example entries, so you know what to expect.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px solid ${TEXT};">${sampleRows}
          <tr>
            <td style="padding:12px 0 0 0;font:700 15px ${SANS};color:${TEXT};">Balance</td>
            <td align="right" style="padding:12px 0 0 0;font:700 17px ${MONO};color:${TEXT};">&#8377;${balance.toLocaleString("en-IN")}</td>
          </tr>
        </table>
      </td></tr>

      <tr><td style="padding:30px 28px 8px 28px;">
        <div style="font:700 18px ${SANS};color:${TEXT};margin-bottom:12px;">Set up in five steps</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${stepRows}
        </table>
      </td></tr>

      <tr><td style="padding:22px 28px 30px 28px;">
        <p style="margin:0;font:400 15px/1.6 ${SANS};color:${TEXT};">Questions or ideas? Reply to this email. It goes straight to us.</p>
        <p style="margin:16px 0 0 0;font:400 12px/1.6 ${SANS};color:${MUTED};">You are receiving this once because you signed in to MaxLedger with Google.</p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function buildText(firstName: string | null): string {
  const balance = SAMPLE.reduce((sum, line) => sum + line.amount, 0);

  const lines = [
    firstName ? `Hi ${firstName},` : "Hi,",
    "",
    "Your MaxLedger ledger is open. Income, expenses, budgets and pending payments now sit in one place, saved on your phone and synced to your account.",
    "",
    "What a ledger reads like (example entries):",
    ...SAMPLE.map(line => `  ${line.label}: ${rupees(line.amount)}`),
    `  Balance: \u20B9${balance.toLocaleString("en-IN")}`,
    "",
    "Set up in five steps:",
    ...STEPS.map((step, i) => `${i + 1}. ${step.title}: ${step.body}`),
    "",
    "Questions or ideas? Reply to this email. It goes straight to us.",
    "",
    "You are receiving this once because you signed in to MaxLedger with Google."
  ];

  return lines.join("\n");
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, { error: "Use POST." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceKey) {
    return reply(503, { sent: false, reason: "not_configured" });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  let gmailUser = Deno.env.get("GMAIL_USER");
  let gmailPass = Deno.env.get("GMAIL_APP_PASSWORD");

  if (!gmailUser || !gmailPass) {
    const { data: config } = await admin.rpc("welcome_email_config");
    const vault = (config ?? {}) as Record<string, string>;

    gmailUser = gmailUser || vault.gmail_user;
    gmailPass = gmailPass || vault.gmail_app_password;
  }

  // Not set up yet: do nothing and do NOT mark the person as emailed.
  if (!gmailUser || !gmailPass) {
    return reply(503, { sent: false, reason: "not_configured" });
  }

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");

  if (!token) return reply(401, { error: "Not signed in." });

  const { data, error: userError } = await admin.auth.getUser(token);
  const user = data?.user;

  if (userError || !user) return reply(401, { error: "Not signed in." });

  const email = user.email;

  if (!email) return reply(200, { sent: false, reason: "no_email" });

  const providers = Array.isArray(user.app_metadata?.providers)
    ? (user.app_metadata.providers as string[])
    : [user.app_metadata?.provider];

  if (!providers.includes("google")) {
    return reply(200, { sent: false, reason: "not_google" });
  }

  const created = Date.parse(user.created_at);

  if (!Number.isFinite(created) || Date.now() - created > FRESH_MS) {
    return reply(200, { sent: false, reason: "not_new" });
  }

  // Claim the one welcome email for this person. A second call hits the
  // primary key and stops here.
  const claim = await admin.from("welcome_emails").insert({ user_id: user.id });

  if (claim.error) {
    if (claim.error.code === "23505") {
      return reply(200, { sent: false, reason: "already_sent" });
    }

    console.error("welcome claim failed", claim.error.message);
    return reply(500, { sent: false, reason: "claim_failed" });
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    "";
  const firstName = fullName.trim().split(/\s+/)[0] || null;

  try {
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: gmailUser.trim(), pass: gmailPass.replace(/\s+/g, "") },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000
    });

    await transport.sendMail({
      from: `MaxLedger <${gmailUser.trim()}>`,
      to: email,
      replyTo: gmailUser.trim(),
      subject: firstName
        ? `Welcome to MaxLedger, ${firstName}. Let's get you set up.`
        : "Welcome to MaxLedger. Let's get you set up.",
      html: buildHtml(firstName),
      text: buildText(firstName),
      attachments: [
        {
          filename: "maxledger.png",
          content: LOGO_PNG_BASE64,
          encoding: "base64",
          contentType: "image/png",
          contentDisposition: "inline",
          cid: LOGO_CID
        }
      ]
    });
  } catch (error) {
    // Release the claim so the next sign-in can try again.
    await admin.from("welcome_emails").delete().eq("user_id", user.id);
    console.error("welcome send failed", String(error));
    return reply(502, { sent: false, reason: "send_failed" });
  }

  return reply(200, { sent: true });
});

// The MaxLedger logo (160 px PNG), sent inside the email so it always shows.
// Gmail does not show images linked from a website or SVG files by default.
const LOGO_PNG_BASE64 =
  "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";
