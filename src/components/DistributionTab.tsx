import type { Dispatch, SetStateAction } from "react";
import CashDistribution from "./CashDistribution";
import { entryCategories } from "../services/categoryTree";
import { withDeleted } from "../services/deletedIds";
import { ensureEventCategories } from "../services/eventCategories";
import { ensureEventClients } from "../services/eventClients";
import { ensureExpenseCategory } from "../services/eventReport";
import type {
  AppData,
  CashDistribution as DistributionRecord,
  PendingPayment
} from "../types";

interface Props {
  data: AppData;
  setData: Dispatch<SetStateAction<AppData>>;
  onDistributionsChange: (items: DistributionRecord[]) => void;
  onPendingPaymentsChange: (payments: PendingPayment[]) => void;
}

/** The Cash distribution tab: team payments for events. */
export default function DistributionTab({
  data,
  setData,
  onDistributionsChange,
  onPendingPaymentsChange
}: Props) {
  return (
    <section className="pending-page">
      <section className="welcome">
        <p>Team payments</p>
        <h2>Cash distribution</h2>
      </section>

      <CashDistribution
        distributions={data.cashDistributions || []}
        teamMembers={data.teamMembers || []}
        eventCategories={ensureEventCategories(data)}
        eventClients={ensureEventClients(data)}
        onClientsChange={(clients, distributions, payments) =>
          setData(current => ({
            ...current,
            eventClients: clients,
            cashDistributions: distributions,
            ...(payments ? { pendingPayments: payments } : {}),
            deletedTransactionIds: withDeleted(
              current,
              ensureEventClients(current),
              clients
            )
          }))
        }
        onCategoriesChange={(categories, distributions) =>
          setData(current => ({
            ...current,
            eventCategories: categories,
            cashDistributions: distributions,
            deletedTransactionIds: withDeleted(
              {
                ...current,
                deletedTransactionIds: withDeleted(
                  current,
                  ensureEventCategories(current),
                  categories
                )
              },
              current.cashDistributions,
              distributions
            )
          }))
        }
        onDistributionsChange={onDistributionsChange}
        onTeamMembersChange={items =>
          setData(current => ({
            ...current,
            teamMembers: items,
            deletedTransactionIds: withDeleted(current, current.teamMembers, items)
          }))
        }
        pendingPayments={data.pendingPayments}
        onPendingPaymentsChange={onPendingPaymentsChange}
        transactions={data.transactions}
        expenseCategories={entryCategories(data.categories, "expense").map(
          item => item.name
        )}
        onAddEventExpense={expense =>
          setData(current => ({
            ...current,
            categories: ensureExpenseCategory(
              current.categories,
              expense.category,
              Date.now(),
              crypto.randomUUID()
            ),
            transactions: [expense, ...current.transactions]
          }))
        }
      />
    </section>
  );
}
