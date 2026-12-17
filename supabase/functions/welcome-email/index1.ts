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
  "iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAABCTElEQVR42t19ebRsV1nn77fPqeHO972MEAJkEDAhEAIYxoV0MwUSRJE5AXotV2sDCog0ILQNC3o1orQMAtq0DRJE6EYRMYGAEBAE0TagkARCkpdAXh4hb7hD1b23qs7ZX/9xpr3P2WeqqhcSK+uul/duVZ199vn27/u+3zcRx+el4p/A/Mder3d/pdT5GngYyXNJOYNQp4JYJbkMABoEIRAAAMHof8D4f0Ti35AABCIACQACgPFP9r7kxdwCo6skL0n/TK+b/5DY7yx8N+ncCHFc2/q9sU4a3yEixn0lW5p9a3bfyVvEWBuTLwTEuCMa1xMZgNwSwY8JOSCK10L4Le153x5tbt6SW6YPQMc/c33xOAgeAYTx3zvL68uPkZBPhcgTBXIOyVXmHpb5d51uWLNXXtDy32eJjBgPRcrEpUzMkt8wXp8pOAoSHxty+i3NhC7ZAcmJMYvrFePARCuAQGfvTfeH1scLByMT1i0IrgN5NUWuGgwGXwcwid/lxR/VdzcBtARvdXX17FDkUqE8n+ADaW0w0xsQESavKoFq/xDZUHAFlOJDFZoPn6Boh1CYu6hi2Saa3Ef5+sQStuw7dBG/je9gLIDRp7UhrBLLlC1uhkiKcdH0OSbfLQCg9fdBfNyj99Gtra0b5y2I8xBALxG8xbW1CyjhqyB4NsnF+OYl/n1yc6wVMiabHytKKgNxZG7nprCO+CkamqsGFWn9aZoFjZQx6XwI7v2RAhLS0sEV6xNaCrpuW6JHJJqkl3yJiOxA8Bei9bt2dnauyT/7n4YAquTOe2tr9/dFvwnASwl48QYGhi3YTjCMxWkQiuaCdeHBZw9AYV4vWwikUi0XbbRMOLLvcR8cMcxHltivVUJMsmR9zO0koUWmeeCa0Ud9RsAQAvLhYBy8bTQa3WKcCD0tek37OQ2ASysrr1aiP0alHgMRFZ8Ixu/htKeChnoBaZ57x9lhifjOcDIb23JMf8jspyhErEWA5Jrm9zTHCxqqWTnMBQGppt0KxUgFaZKeUuoCKvWSbq8znown/xBfyGtwSueCgD6AoLuy8jM+8ccknwgRiEjA6HfzMU7jY0cyt8gqtMsjAWdCRhu9pOKYuIW2CeJkmCapQ+O8q5bo5UZGNbONHb8Ckn5sqlxNwa9ub2//IJGN44WACaqFC2trz1aUTxM8B5AgPnrePF3qhNpwG/ZimFCc4zkTx2fq1C8NhEGZsd9ghbFAFw5cUZk2F0KHPuFcnpKKH0dI8ixAv6i70LtpPBpf21arei3kQQEIl1dX30jijwgukAgB+BThvPkcOATQrW7KHpW57HbK33ZApIFQ03jgNqbVuUwucsV1zyQtI4u11rMYe8TjwboRgBKREOQSyed2e/1gPBp9pY0Qem2Eb3Ft7b1UfD0gIYQQ0V5mOs9P9aY/uQdoUQ+lIs8S3qyZ95xH2fLP0KI7bC7asOUqrsyKleXvr9mqHMLGhHJna5K84fNSADQEWik+qdfvnjgeja9oKoRec+FbeR+Bl4vWAQQeIMr23epUWY2rlWxfnqR2CGE7B2Fac5cldAsraBjHZ0mn8NTtkGsfyPZklI2ARWdnjmhIER2SfFSv3zt5PBr/TRMhrHuDnyIf8HJoPSHQYbzXLD1XVee0/CSSbPiJNn70rN4vc1hV7onbvBwtW1ZKjicqcZqFCJ8y9ogt7ilP0Kd7Tabr48xCSCWCCake1e12ThyPx1cgC+O1FkAfQLC8vvpGAq+H1hMAnfaCIKVCYZ1mco4sXjMP1+Xg2AJYhnZuTGPhWNKJnwlJohI0J22bNzVDSsTSiFRwClVqHhQzigLLep1aHD0RmSiFRxs2YakQskIww+Xl5WeJpz4FrYNmvJ5uhUr58BVL1fgsrJF7Q5vSESahnPF72nlfthdcrgWahgvr7dR5cJyG0zQfiib50lAp5Qv0Lw42B3+FkqgJS1xsvba2dkag9bcAWTH+veJ67SIFUqFy3YI8iz0npYLQ5kGVe8cmGT0NCdPuTjBXAdQFcJiTIOr4Otse1cM2NzcPJLJVLhWGlpiI/CmJtXomt4nw0enpxgT2PB4J7Li6NHaECnZRLgoh8RqzZWrH/YrLqJiLmZD/wfxQ6ni/lETZJmuB6D81LA9W2YAegHBpfeU3CPWrInqK6AYd12LB+2KpOqgjfcu4P2l8API5eHmBa27XutdVJIDvWhXbDgGPC0doCmGgFM/odHvHJuPxN5AL2TGHhrKwf/9pKgyug5YlQBruoqA8Zw0FikISg7s03ahM4MrM7nxG0ZQP1pGdUvxMmfoVhzd89xK8ck/f3s8wDvvNSSSTDRvqIDxnd3f3IIzkBZU/2ioI3qqAFUB08zXQibCJg1cgaCPSyKX5TR+xBO0Ad/JFFvXIP0ipUPUFJyiv8qx91CVoITlbUaYWPrnLhc/wGkTShOCEmtGzr4mxPbiiPPXWvLTTRL+lffseDB1+S3SEfIRwuhsUlPH8qQco+Qy1IueVN7jdmc60kLGQ4tdQtTZNJnWjfl50VHG9aQ59uX0oIoVjpcqQehq0ZHXUSsfPhA7DZnqKTEdwIxQSAi0PGw6H300EU5lPUXTwehUlIeo2CCyF+go3Wkj8EPIbLRZyGLUf0tS5KQ/RSY2jU4ysNH0vUR4hye4n+dFxLFdXeeOsjilZwjytU1NxhSTvKom4SKNdqTUDEee4ahCeUF5vnsJEb+koqVSuJ6QXbwjr/E5ajnwUc7TTgJjafMwhS2l8NA3oF1OHzDy78kwYcWQzs1SgigS0TPl8q3lLyQlYmY0VGjUxs6NPboVWXmXdk8hswdldFB1fiBDBKJwEPxsns6o0Y9nX+qWE9KOM17rr5eOUdTUO9VVq5uEWYa0adP3apkvcV8l7vUUEbOdEFN9Kp/OU2L2suS+PhBcjkSrx8WVKRGLlvuconzLeZGozEIzTt/rKVy9NzlaSwdyFwqVNDxwhOXwRKCYoUjRbq8oWpzGeyxIS3KjIigzjOaCKNH4A2d9i80JqFFwSnpzH2gWocKoa3Ngc9o5ME1guBdAFECoA0l9evhBQZ+loRWr60yQ1ZwCQGSmK6gfB2OueXeim+1zz8B6ZHOQac9tQm2mceEpUUs4ipvLMGGl1V1WfTlkNBYH2qM7q9/sXIkmpIr2nkxCKaPcXFVFNYAuT6UCUcXSEEXw/PimsU1JU05jayb7oFkJX5sRI64PY9jjQec/Vnr84bNeWatfxb6JJCj3v6UAU5SApT9QSpdOw1JguLjpvz0hSaeqgVDJ7VFt5bW1RsBkyNSsIQs1DcRcXVW00G6GpGOXtbV0MGqhYubaYqnGTznBwtkW6qn06b2O3mIQ8EQBVv7/vdIicG/FUaSeMEpIYBpo58EDyy3X7UKahe3zVIhv8flbbVLX+Ls7gV7KCy6MRyWHpfqmW64ydp9kcEMtKiug4nNvv909X9PUFIJcB6nrFWL3Jyqkq6OTjqFRa56BbomAzVGJDxJPKz1TbkXQSDvVe6nywhEa0wspyZp2I521BqV/pXMKEKb2nSSyTvMBX1Bek5NsM12ALe4UkROupMGg+KMiSh9HW7qJh+9KKb7cXscb+X+pBW8eodY5hPpzJFmbHLFIiEOq4hFAu8EGey3gjI2S0q7qakpZOIZP540Azb7jtqaw+BtWF5rbNNN26dLvdSOy7nNqdzhzTU3nyswohAQjlXB8iZwoEkUzmKxKmFxnzRJaeTocxLQ0Qteohu6In09iJ5deSEqdsFjNdpXHvpgJc/76mhWGuQqvjnxIBISg40xfwZIpATZF44DyZib2QeLoizgeaan3J+9GcCQWdlWmVD6g6U7oc+VjijLQlSQwqhJxaK7jj2ZXHGZhn0lVbGBSBUE72IbKathlqtGgXTNtpUKwwWsvUchZPLj/tzZr2JFkxZWgyfc1wXSZLexssvncjFUsMreCsDS6Jhdvvz9t3zsrjRs+meaKu280rC1jE5VCrXFxdEZvT01NsojtLeU6Fz84Nmj5SUdHsccq6CFfZYyuvHpji4GXNhmYtcpran23SZi8xLVzCLgJfCl5bnQ1ANMl+TpWpSEPFV36TpUmUrYnpqnZud1U3rdzKEuFt5X2bHvgURzD+nJp2zTFqqwb7USZNkYwIfBjJoVGiKNC0LkM7+D+YPUzMdB4KRLL6V3vTqytcnWEiw7asEtCicMzUzs6JfNN65hptul7l+ldXaAkp8crFUPczMQpNun5VHg4BJQpc+GYr4bRUUlzNI+h04rMbkEwonQKDEvvQpfojdOKMyFO9scpBg7C18M1iCigwi6c3QDPWeNz5jOY6QdDTouBUGdlmY+Dsmr5TSpwpTXAKpRnxiDZAKjo+JU20zYKkYiPF5o7BPFtcN3dGZu+tkokJTc0RI4vUUmAVVX4Vd1CI+UzpddcioDNW7Q7y+hFj4pJoNiIok0aS4uiLZ1ldRpI1C7W8rsyQJtbiHEPkx8kbbMK9mVknWiTt/1J2rbJuWmaGepzZWyi6aop4laZNjZCzMs4vYEy7RDZgrgql/MvL+7zQalFmk88u70cII+tBVQi5oC5WGwe259okrolaN+0niQsIqxHRdHzKEUzlaqbTZu3M0Vwl60xsyqqDUhkiNSmh+DBYqcdST2uXY2/x5UcUTPxRVvN3ZJlPo7MMD0GaFFpJVqcZqvUB8bpzR+GUQCiNvPp6B0QcXGSpLrC3OH9IU/QwBTaEXaZDy2oqBmvEGLRTTAppZNuazwoVzQOojGdYxx+nDyyuECF8M/xGadJdgCXkb+btWjecwm6Glcx9rUiuuJvGYbAIcu30lgVifHSavjFlvUxr5xzV2Gc0bHYFs5GlMbGo4mE5LEIyrqTI0F8MHZRQYHC0ioOWEgeQOeFlNtdGUBEjo6UHpULoGH8PDRoaQNR6n2hRN2scuVTN1pQ1ssYszkzQeOPGASQIwX4X8GgkGrrSqNq4/1UHq6zBueta+ZEMKkcOSwGlEi8/UalVj1Sc+xcN0JFxAOztwNXsqVrpCbDYA/0EsVhhCuQmMEk+RKrSsV8iWYs3ppZdcRWm2cV0rwi/afpQ2p7MIIfzVITLcK2ek2Z79CQhowDevdbhra8guOEQwtEYXOoB4fHK2sjbmE277tXVqmVTiuxyBac/apFOTiWmCNkdY+FB98XiL/wcwu1BdDgLD9yB4kpBhhPsfOqfEG4OAF/Vbl+C0lLAORqXoiW0YplVzQ5/q8ZDZcTlLJ5h+lFFyO4E3QfdG0vveAGw1Aeu/TGGv/vXGB04BK4tRM1C0r4lhHBWIaw2J5pFhPKfj/5f66pUW5cTV63eKQA7PiaHjgInLqL3nIdBNoaA50gjoZ0kJjqEv74CbxTi2J98AVxfchxoG3EjM00MCpzOJWbxe+YINQcGW85n9Amv2+u9eVovsX3qU7nQUinIzggLjzwb/lPOgd4agPdbx+KTzgPuGGB8/Y+Ajg94CYeo5lLu6bZv23CMtFRwdG/agXLu/jkqU7A5QXSsSSmEeyPsXfUddE9YhjrrROiNXXAUQkZjYDSJfvYmkL0JZBRARhPI7jiyoK+7HXv/dBPY9wERqPTq7iNZQEQmuXzZ6C9l2fqoNZFsm3HGrrhzD4AnNk4QRM7V9i6CRWDxbc/C+isvhhcCshsAnpeeSso8UorK+gq2cT5MRG9TuSap3aRriqkoAq/bAToKG2//DCZfuBbcvwChjtSx8SMeo0ZoHgFPRT8iJaLAUkOigNtkSnulRfPpSDpB8xZLTI5ku6wP16jVmQqnaTLzMdwntqZHYBwiGAzRueyR2PcHl6J/2gnQm7uRXcOE+CSimmfOiIIypdDm6RXlQDw2siRrX1oAD5Cuh823/TXGV/wrsNxLHTUR5nr12BRw2SGoQ6y8lSX5Co6GXKzkOsiqWdBuFtvPnAXC/CDb5I51Zn2ER7ch598Lax+4DCtPOR/Y2ovqSlS2GRS2IKTrIj3NRSMd/UoXBUOouACLqD6sLDze4hrSx64FaqELdfJqtE+CLNkjts1Equ5EKg5Tc1dPpu7lHalx1VhROPrmzaeARSJnIoYzmz2MjoyIQJSCbO0i6CssvuUS7PvNp8PThN4dR4Z48l8DlRwhZhtKppkzJVJ0M0QEWuti568yCkZ0ZEMmf+bVYwzUaneMlf/8DPgXngnZGcEcKZpqBhpagYknU8QwWn0Zaw6aFLWhKRflwQoXCgJKpkILzFEIVZZ9w9zSkyZFcdGxMFbJ2zvwX/Bw7H/3pejd52TozR3QS1Sy1MqOUEo86HyPv5ZF48wT8DkNQtZYRFW9rZODCnAwwsqrL4L31HOgjw1S4RMItCFvdrJrPf/Y5rSVlcfaDlg9+MzkhMhcmoyXaUSTyM3CXgnXFB4ZQD/4FKy/7zKsPOUCyOZekl8UI6dqdaDK1W8b21JASsG8z3fOd9rSBXVGq85Eq+gQcjjGyqsvgv+ch0M2htHBc1iyYgaUHKqShgesixbdXfMSexb0T+GlC257nS8jMT8lHiFbewgWiMW3XIx9r7oISgOyO44fipEA29qycVWKqYbCaPTBSUTQ0W7O2QLDKjlQmaJUBCYaahxi9Q3PROe5j4DeGEbUVZoaVVcCq6zGuCaP2kYG6kVVGqMNOafeh83T4sXpPWb2HtLOIXD03aPEMcX446Iyley98OHY/65L0T89UslQKiGvpsiU4ZQUTTJyVQDqWNVrgDrmywT5HtIpDyhhAfk0BOIpyO4Ynu9h9W3PhX/JQyDHMuEzrytGzx3GlEgqoNbyI3VOaamSiUaHr/nuyuwC2NwGzHcelpy2ZaUtYm61Mgz+pJu1PjqAnHcK1t53GVaefD6wtQvREXqIABQ1hacmFULYIOvDukedoqFC9hMJpLaQL+UEPQVs7qJzyjpW33kpvMedFQmfp4wuFyymAKdJxwL0uxHJnXOQkhNfdqycOCew0H1aAcyyZ9RsNIypSmazBcVGQoeMFBh7yTxPLTpCiu09BH1i4S3PxPpvPh2+ALIzATyv6H61WFM7MloqP5KbqW4IH0F6Wds7RWBjiP6FZ2P1vZdBPegkYHMn9viZEvFOBSwC9DrgD48h/PNvwltdcjAvAg0NQdhIcFh9Iy0Otb2/jQWw3VirKpuv6UOTittjioQpN6EBUQqYhAgHO+g8/xHY/+7LsHD/UyCbQ4iiUe9SRxVotBiI2nDzXdknpsPB2KwAEGhwew/LL3o8ln/3OcBaFxiM4mhG8vztGLBBAUbPShHYmWD7A5/D+INfgbe8CPGURee0CaXn5/olXOP0Ahi9fNxlr5pGkA27UieORVLAl9BbYmUME+HRAXjOyVh5/2XovOdvMfiba6AXu1C+B2qdqahaZDt+3qHp5QoE4hMYjuAt9rD82l9C56IHQ7Z34uhHYvOpwlLzwC5aQ3V9BN/5EeB1MPjQl8F+F6rbtZykJnF0GqSxmS0dd31OhbDx8MdcJ4y5CeDMxdFSeu4cLJZAG6NGkxtLBTEqfgC2Rwi7CgtvegY6594HW+/7AiY7I6ilHhhng5QLopPNc/xbfUVdXbxaGBHt2NhB94H3xvIbLoZ64CmQY4
