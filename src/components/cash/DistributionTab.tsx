import CashDistribution from "./CashDistribution";
import { entryCategories } from "../../services/categories/categoryTree";
import { ensureEventCategories } from "../../services/cash/eventCategories";
import { ensureEventClients } from "../../services/cash/eventClients";
import type { useDataHandlers } from "../../hooks/data/useDataHandlers";
import type { AppData } from "../../types";

interface Props {
  data: AppData;
  handlers: ReturnType<typeof useDataHandlers>;
}

/** The Cash distribution tab: team payments for events. */
export default function DistributionTab({ data, handlers }: Props) {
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
        onClientsChange={handlers.handleClientsChange}
        onCategoriesChange={handlers.handleEventCategoriesChange}
        onDistributionsChange={handlers.handleDistributionsChange}
        onTeamMembersChange={handlers.handleTeamMembersChange}
        pendingPayments={data.pendingPayments}
        onPendingPaymentsChange={handlers.handlePendingChange}
        transactions={data.transactions}
        expenseCategories={entryCategories(data.categories, "expense").map(
          item => item.name
        )}
        onAddEventExpense={handlers.handleEventExpense}
        onWalletEntries={handlers.handleWalletEntries}
      />
    </section>
  );
}
