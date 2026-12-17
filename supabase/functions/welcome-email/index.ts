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
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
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
    title: "Set up categories and budgets",
    body: "Give every kind of spending a home and a monthly limit, and see how much is left."
  },
  {
    title: "Track pending payments",
    body: "Note what people still owe you, record part payments, and see what is outstanding."
  },
  {
    title: "Back up your data",
    body: "Your ledger is saved on your phone and synced to your account. You can create and restore backups any time."
  },
  {
    title: "Export when you need it",
    body: "Send your records to Excel or PDF for tax time, your accountant or your own files."
  }
];

function buildHtml(firstName: string | null): string {
  const hello = firstName ? `Hi ${escapeHtml(firstName)},` : "Hi,";

  const rows = STEPS.map(
    step => `
      <tr>
        <td width="44" valign="top" style="padding:0 0 22px 0;">
          <div style="width:28px;height:28px;line-height:28px;border-radius:14px;background:#22c55e;color:#06210f;text-align:center;font:700 15px Arial,Helvetica,sans-serif;">&#10003;</div>
        </td>
        <td valign="top" style="padding:0 0 22px 0;">
          <div style="font:600 18px Georgia,'Times New Roman',serif;color:#f2f5f3;line-height:1.3;">${escapeHtml(step.title)}</div>
          <div style="font:400 15px/1.5 Arial,Helvetica,sans-serif;color:#9aa8a1;margin-top:4px;">${escapeHtml(step.body)}</div>
        </td>
      </tr>`
  ).join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>Welcome to MaxLedger</title>
</head>
<body style="margin:0;padding:0;background:#0b0f0d;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your money, in one place. Here is how to get set up in a few minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0f0d;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#141b18;border-radius:16px;">
      <tr><td style="padding:36px 28px 8px 28px;">
        <div style="font:700 20px Arial,Helvetica,sans-serif;color:#22c55e;letter-spacing:.2px;">MaxLedger</div>
      </td></tr>
      <tr><td style="padding:20px 28px 0 28px;">
        <h1 style="margin:0;font:400 36px/1.15 Georgia,'Times New Roman',serif;color:#f2f5f3;">Know where every rupee goes</h1>
      </td></tr>
      <tr><td style="padding:18px 28px 0 28px;">
        <p style="margin:0 0 12px 0;font:400 16px/1.6 Arial,Helvetica,sans-serif;color:#d5ddd9;">${hello}</p>
        <p style="margin:0;font:400 16px/1.6 Arial,Helvetica,sans-serif;color:#d5ddd9;">Welcome to MaxLedger. Your income, expenses, budgets and pending payments now live in one place, saved on your phone and synced to your account.</p>
      </td></tr>
      <tr><td style="padding:32px 28px 8px 28px;">
        <div style="font:400 22px Georgia,'Times New Roman',serif;color:#f2f5f3;">Your setup checklist</div>
      </td></tr>
      <tr><td style="padding:16px 28px 0 28px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}
        </table>
      </td></tr>
      <tr><td style="padding:8px 28px 36px 28px;border-top:1px solid #24302a;">
        <p style="margin:20px 0 0 0;font:400 14px/1.6 Arial,Helvetica,sans-serif;color:#9aa8a1;">Questions or ideas? Just reply to this email.</p>
        <p style="margin:12px 0 0 0;font:400 12px/1.6 Arial,Helvetica,sans-serif;color:#6f7d76;">You are receiving this once because you signed in to MaxLedger with Google.</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function buildText(firstName: string | null): string {
  const lines = [
    firstName ? `Hi ${firstName},` : "Hi,",
    "",
    "Welcome to MaxLedger. Your income, expenses, budgets and pending payments now live in one place, saved on your phone and synced to your account.",
    "",
    "Your setup checklist:",
    ...STEPS.map((step, i) => `${i + 1}. ${step.title}: ${step.body}`),
    "",
    "Questions or ideas? Just reply to this email.",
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

  const token = (req.headers.get("Authorization") ?? "").replace(
    /^Bearer\s+/i,
    ""
  );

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
      subject: "Welcome to MaxLedger. Let's get you set up.",
      html: buildHtml(firstName),
      text: buildText(firstName)
    });
  } catch (error) {
    // Release the claim so the next sign-in can try again.
    await admin.from("welcome_emails").delete().eq("user_id", user.id);
    console.error("welcome send failed", String(error));
    return reply(502, { sent: false, reason: "send_failed" });
  }

  return reply(200, { sent: true });
});
