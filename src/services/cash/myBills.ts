import type { MyBill } from "../../types";
import { sumMoney } from "../money/money";

/** My payment plus every member's amount. A blank amount counts as nothing. */
export const billTotal = (bill: Pick<MyBill, "myAmount" | "members">): number =>
  sumMoney([bill.myAmount, ...bill.members.map(member => member.amount)]);
