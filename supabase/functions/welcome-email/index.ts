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

const PAGE = "#090d0b";
const CARD = "#131b17";
const INK = "#0b120f";
const GREEN = "#1db777";
const GREEN_BRIGHT = "#34d399";
const TEXT = "#eef3f0";
const MUTED = "#9fb0a7";
const RULE = "#26332c";
const RED = "#ff8f66";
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
            <td align="right" style="padding:10px 0;border-bottom:1px solid ${RULE};font:700 15px ${MONO};color:${line.amount < 0 ? RED : GREEN_BRIGHT};">${rupees(line.amount)}</td>
          </tr>`
  ).join("");

  const stepRows = STEPS.map(
    (step, index) => `
          <tr>
            <td width="36" valign="top" style="padding:16px 0;border-top:1px solid ${RULE};font:700 18px ${MONO};color:${GREEN_BRIGHT};">${index + 1}</td>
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
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<title>Welcome to MaxLedger</title>
</head>
<body bgcolor="${PAGE}" style="margin:0;padding:0;background:${PAGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="background:${PAGE};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${CARD}" style="max-width:560px;background:${CARD};border-radius:16px;overflow:hidden;border:1px solid ${RULE};">

      <tr><td bgcolor="${INK}" style="background:${INK};padding:28px 28px 30px 28px;">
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
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px solid #3a4a41;">${sampleRows}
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

  // Only now, for a signed-in, new Google account, read the Gmail settings
  // (and the Vault). An anonymous, non-Google or stale call never reaches it.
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

// The MaxLedger logo (104 px PNG), sent inside the email so it always shows.
// Gmail does not show images linked from a website or SVG files by default.
const LOGO_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAGgAAABoCAMAAAAqwkWTAAAAwFBMVEULDAsbuXkAAAAPExEcxoL5+vsTRjIalWUQJx7p6ewQLSEROCkcwn0mJyfFxscbvoDc3d2io6RlZmYKDAsLDQwLDQx4eXkcqW8XZUYKDAsKFxAZiFsMDQ0VVjsKDAwcjGIgx4MYeFAWXUAc0YhMTU0NEA4sMC8gunxSU1OHiIqbnJ24uroMEAwgq3Ugwn8h0Y1cX2FeYGB+f4B9gILd3uHe4OIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADFfIbvAAAAQHRSTlP+/wH/////////////////////T7bP////ixH/If9r////////a////////4r///////////8AAAAAAAAAAAAA1X2IfAAAA2RJREFUeNrtmmlzqyAUho+FiFvTpGqNNnvb2+3uy///axfcAGPTCEKnM3m/dArKw3k5KBkPXHS0jPMENJXk8bI7Lsj/xtqQFhYfAa1TGFHp+g1QPCqmRMU9oCIHA8qLLqhIkAkQJIUMKlIwpLQQQeY4lCSCEjCoyr0SlINR5Q0oBsOKa1BqGpRWoAcwrnUJSs2DUgaKwYJiCkpsgJILWIIVLSG2A4ohtwPKwdBT+2CR4KyzPq8QQp9gkgMuDbxagyFkgwaQvG9bp9RjCMMsDDF2wgHXe1lUgrA7CIQgcJwIL062j0afKYPoXeRU+xC4jgbIiU60D0EYaYFOtK+NRx10in20dxXpg961j467wPW1GbkLB25VDnKi6Jh9NF7ScCKCMvWIavve3nFZw3Hu9oA89YiO2Cctj4N3gAY/5WQQHaTPPtqw23KHV6wBKYLwkexD4BHenwVsvW6DgTHVG9bd4bfso1TX4Wl9y+YRZltPCYRD2EfNYPLmZbYJk1ixtsV353EoKGy2n5hVgn1iVje2bdh6KYOY7332HdiGqgmpg9jOjw427wKL2caucqsWjYjkTcmmL9sWVlntRvogyT46cti1rQSpRRRIEcn2OS2nsg10QOHBQ1+wT7SNv5LGiKhrn2zbGBHJhydun2TbGBF1Tmli9mVh522uAkL9IME+0TY90FVfROVrm/bgg7dGA7oabF0LksVWrzrEdjuUQEJEfWeE3oORKgg3EV3/vuF64o79FJpvfrWgQA3kwuVE1Ixf4ovtPtKMiIKkAWc0nv1mszIAQtMZl/9KO7PtD0L/vPpC+3SEZOhmHRAHb9g1l7z1Eo2QDAedBGPSd87XishlMxeEOKjbrrdhXQhmE7/VZNqC0FRqR9qgL/VQZW6VWVeD/k38UbLuqncf+Rw0SnoLLz54uhZ0z9fovtOuDTKadcIanQhSjyhqngzP81Yv8xsO+jMX9Ky5RlE3Gf7CO8kw/MyAS9H0nnQfqr0gD9y78o6hv4/QbUYIYQeD+ZRr9sLOQllGX+Qgtk/n7EcZqe4466yzPr8SWxhrn96sfUy09nnU2gdfe5+wrX2Uv1ibB63tFk7YKwWxVtxiulxHrHSyVYBkraSKFYmZ9E0qe/tqJA+KjyvkY0E9jFyaWHx4saXJ8tH/Fd87NBJtUsoAAAAASUVORK5CYII=";
