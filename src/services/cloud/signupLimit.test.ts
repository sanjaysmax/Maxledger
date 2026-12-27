import { describe, expect, it } from "vitest";
import {
  SIGNUP_CLOSED_MESSAGE,
  redirectErrorMessage,
  signInErrorMessage
} from "./signupLimit";

describe("sign-up limit messages", () => {
  it("explains a refused new account", () => {
    expect(signInErrorMessage("Database error saving new user")).toBe(
      SIGNUP_CLOSED_MESSAGE
    );
    expect(
      redirectErrorMessage(
        "",
        "#error=server_error&error_description=Database+error+saving+new+user"
      )
    ).toBe(SIGNUP_CLOSED_MESSAGE);
  });

  it("leaves other messages and normal addresses alone", () => {
    expect(signInErrorMessage("Sign-in failed.")).toBe("Sign-in failed.");
    expect(redirectErrorMessage("", "")).toBe("");
  });
});
