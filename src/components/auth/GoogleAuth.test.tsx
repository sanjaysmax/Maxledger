// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import GoogleAuth from "./GoogleAuth";

const signIn = vi.hoisted(() => vi.fn());

vi.mock("../../services/cloud/supabase", () => ({ signInWithGoogle: signIn }));
// The wordmark draws on a canvas, which jsdom does not have.
vi.mock("./TechText", () => ({ default: () => null }));

afterEach(() => {
  unmountAll();
  signIn.mockReset();
});

const googleButton = () =>
  Array.from(document.querySelectorAll("button")).find(button =>
    /google/i.test(button.textContent ?? "")
  );

describe("GoogleAuth", () => {
  it("shows why sign-in failed", async () => {
    signIn.mockRejectedValue(new Error("Network is off"));
    render(<GoogleAuth />);
    await click(googleButton());
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("Network is off");
  });

  it("opens the app as a guest without signing in", async () => {
    const onGuest = vi.fn();
    render(<GoogleAuth onGuest={onGuest} />);
    await click(buttonNamed("Continue as guest"));
    expect(onGuest).toHaveBeenCalledOnce();
    expect(signIn).not.toHaveBeenCalled();
  });
});
