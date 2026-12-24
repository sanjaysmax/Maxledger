// @vitest-environment jsdom
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, unmountAll } from "../../testing/render";
import type { Transaction } from "../../types";
import TransactionForm from "./TransactionForm";

afterEach(unmountAll);

const entry = {
  id: "t1",
  type: "income",
  title: "Event payment",
  amount: 800,
  category: "Salary",
  date: "2026-12-20"
} as unknown as Transaction;

function submittedFields(linkedLock: boolean) {
  const host = render(
    <TransactionForm
      formRef={createRef<HTMLFormElement>()}
      formType="income"
      isEditing
      editingTransaction={entry}
      linkedLock={linkedLock}
      fieldErrors={{}}
      categories={[]}
      availableCategories={[]}
      subOptions={[]}
      selectedCategory="Salary"
      selectedSub=""
      onCategoryChange={vi.fn()}
      onSubChange={vi.fn()}
      onTypeChange={vi.fn()}
      onSubmit={vi.fn()}
      onBlur={vi.fn()}
      onChange={vi.fn()}
      onClose={vi.fn()}
    />
  );
  return Object.fromEntries(new FormData(host.querySelector("form")!));
}

describe("TransactionForm", () => {
  it("sends the money fields of an ordinary entry", () => {
    expect(submittedFields(false)).toMatchObject({
      type: "income",
      title: "Event payment",
      amount: "800",
      category: "Salary",
      date: "2026-12-20"
    });
  });

  it("lets only the name change on income from a pending payment", () => {
    expect(submittedFields(true)).toEqual({ title: "Event payment" });
  });
});
