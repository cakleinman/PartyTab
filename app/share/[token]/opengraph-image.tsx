import { prisma } from "@/lib/db/prisma";
import { renderOgImage, TabCard, TabNotFoundCard } from "@/lib/og/cards";
import { OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og/theme";
import { computeNets, computeSettlement } from "@/lib/settlement/computeSettlement";

export const alt = "A shared PartyTab tab summary";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

/** "$1,436.00" — display only; amounts stay integer cents everywhere else. */
function displayDollars(cents: number): string {
  return (Math.abs(cents) / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  const tab = await prisma.tab.findUnique({
    where: { shareToken: token },
    include: {
      participants: { select: { id: true } },
      expenses: {
        select: {
          id: true,
          paidByParticipantId: true,
          amountTotalCents: true,
          isEstimate: true,
        },
      },
      settlement: { include: { transfers: { select: { id: true } } } },
      acknowledgements: {
        select: { fromParticipantId: true, toParticipantId: true, status: true },
      },
    },
  });

  if (!tab) return renderOgImage(<TabNotFoundCard />);

  const totalCents = tab.expenses.reduce((s, e) => s + e.amountTotalCents, 0);
  const hasEstimates = tab.expenses.some((e) => e.isEstimate);

  let transferCount: number;
  if (tab.status === "CLOSED" && tab.settlement) {
    transferCount = tab.settlement.transfers.length;
  } else {
    const splits = await prisma.expenseSplit.findMany({
      where: { expense: { tabId: tab.id } },
      select: { expenseId: true, participantId: true, amountCents: true },
    });
    const nets = computeNets(tab.participants, tab.expenses, splits);
    transferCount = computeSettlement(nets.map((n) => ({ ...n }))).length;
  }

  const settledCount = tab.acknowledgements.filter((a) => a.status === "ACKNOWLEDGED").length;
  const status =
    transferCount === 0
      ? "All even"
      : settledCount >= transferCount
        ? "All paid"
        : `${settledCount} of ${transferCount} paid`;

  return renderOgImage(
    <TabCard
      name={tab.name}
      people={tab.participants.length}
      total={`${hasEstimates ? "~" : ""}${displayDollars(totalCents)}`}
      status={status}
    />,
  );
}
