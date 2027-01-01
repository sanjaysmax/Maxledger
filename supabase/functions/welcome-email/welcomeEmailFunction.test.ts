import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Tests for the server function in supabase/functions/welcome-email. It runs on
// Deno, so Deno, the Supabase client and the mail library are faked here.

const fake = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  insert: vi.fn(),
  eq: vi.fn(),
  sendMail: vi.fn()
}));

vi.mock("npm:@supabase/supabase-js@2", () => ({
  createClient: () => ({
    auth: { getUser: fake.getUser },
    rpc: fake.rpc,
    from: () => ({ insert: fake.insert, delete: () => ({ eq: fake.eq }) })
  })
}));

vi.mock("npm:nodemailer@6.9.16", () => ({
  default: { createTransport: () => ({ sendMail: fake.sendMail }) }
}));

// A path in a variable keeps the Deno file out of the app's type check.
const FUNCTION_PATH = "../../../supabase/functions/welcome-email/index.ts";

let env: Record<string, string>;
let handle: (request: Request) => Promise<Response>;

const newUser = () => ({
  id: "u1",
  email: "asha@example.com",
  created_at: new Date().toISOString(),
  app_metadata: { providers: ["google"] },
  user_metadata: { full_name: "Asha Rao" }
});

const signedInAs = (changes: object = {}) =>
  fake.getUser.mockResolvedValue({
    data: { user: { ...newUser(), ...changes } },
    error: null
  });

async function call(init: RequestInit = {}) {
  const response = await handle(
    new Request("https://example.test/welcome-email", {
      method: "POST",
      headers: { Authorization: "Bearer token-1" },
      ...init
    })
  );

  return { status: response.status, body: await response.json() };
}

beforeEach(async () => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  env = {
    SUPABASE_URL: "https://example.test",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
    GMAIL_USER: "sender@example.com",
    GMAIL_APP_PASSWORD: "abcd efgh"
  };
  vi.stubGlobal("Deno", {
    env: { get: (name: string) => env[name] },
    serve: (handler: typeof handle) => {
      handle = handler;
    }
  });

  signedInAs();
  fake.insert.mockResolvedValue({ error: null });

  await import(/* @vite-ignore */ FUNCTION_PATH);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("welcome-email function", () => {
  it("answers the browser's preflight and refuses other methods", async () => {
    const preflight = await handle(
      new Request("https://example.test", { method: "OPTIONS" })
    );

    expect(preflight.status).toBe(200);
    expect((await call({ method: "GET" })).status).toBe(405);
    expect(fake.sendMail).not.toHaveBeenCalled();
  });

  it("does nothing when the server settings are missing", async () => {
    delete env.SUPABASE_SERVICE_ROLE_KEY;

    expect((await call()).status).toBe(503);
    expect(fake.getUser).not.toHaveBeenCalled();
  });

  it("refuses a caller with no token or a bad token", async () => {
    expect((await call({ headers: {} })).status).toBe(401);

    fake.getUser.mockResolvedValue({ data: { user: null }, error: new Error("bad") });

    expect((await call()).status).toBe(401);
    expect(fake.insert).not.toHaveBeenCalled();
  });

  it.each([
    ["no_email", { email: undefined }],
    ["not_google", { app_metadata: { provider: "email" } }],
    ["not_new", { created_at: new Date(Date.now() - 16 * 60_000).toISOString() }]
  ])("sends nothing and reports %s", async (reason, changes) => {
    signedInAs(changes);

    expect((await call()).body).toEqual({ sent: false, reason });
    expect(fake.insert).not.toHaveBeenCalled();
    expect(fake.sendMail).not.toHaveBeenCalled();
  });

  it("does not mark the person when Gmail is not set up", async () => {
    delete env.GMAIL_APP_PASSWORD;
    fake.rpc.mockResolvedValue({ data: {} });

    expect((await call()).status).toBe(503);
    expect(fake.insert).not.toHaveBeenCalled();
  });

  it("reads the Gmail settings from the Vault when there are no secrets", async () => {
    delete env.GMAIL_USER;
    delete env.GMAIL_APP_PASSWORD;
    fake.rpc.mockResolvedValue({
      data: { gmail_user: "vault@example.com", gmail_app_password: "pass" }
    });

    expect((await call()).body).toEqual({ sent: true });
    expect(fake.sendMail.mock.calls[0][0].from).toBe("MaxLedger <vault@example.com>");
  });

  it("emails only the address on the token, whatever the request says", async () => {
    const result = await call({ body: JSON.stringify({ to: "other@example.com" }) });

    expect(result.body).toEqual({ sent: true });
    expect(fake.insert).toHaveBeenCalledWith({ user_id: "u1" });
    expect(fake.sendMail).toHaveBeenCalledTimes(1);
    expect(fake.sendMail.mock.calls[0][0].to).toBe("asha@example.com");
  });

  it("escapes the name inside the HTML email", async () => {
    signedInAs({ user_metadata: { name: "<b>Asha" } });

    await call();

    const { html } = fake.sendMail.mock.calls[0][0];

    expect(html).toContain("&lt;b&gt;Asha");
    expect(html).not.toContain("<b>Asha");
  });

  it.each([
    ["already_sent", "23505", 200],
    ["claim_failed", "42501", 500]
  ])("does not send when the claim says %s", async (reason, code, status) => {
    fake.insert.mockResolvedValue({ error: { code, message: "x" } });

    expect(await call()).toEqual({ status, body: { sent: false, reason } });
    expect(fake.sendMail).not.toHaveBeenCalled();
  });

  it("releases the claim when sending fails, so a later sign-in can retry", async () => {
    fake.sendMail.mockRejectedValue(new Error("smtp down"));

    expect((await call()).status).toBe(502);
    expect(fake.eq).toHaveBeenCalledWith("user_id", "u1");
  });
});
