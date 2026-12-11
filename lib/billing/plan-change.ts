// Switching between Pro and Premium: what happens, and the words we show before anyone confirms.
// Pure: safe for client components and tests.
export type PlanId = "pro" | "premium";
export type ChangeKind = "same" | "trial_switch" | "upgrade_now" | "downgrade_at_end";
export const PLAN_NAME: Record<PlanId, string> = { pro: "Pro", premium: "Premium" };
const RANK: Record<PlanId, number> = { pro: 1, premium: 2 };

/**
 * - During a free trial: switch straight away, nothing charged until the trial ends.
 * - Upgrade: the new plan starts now and the difference for the rest of the period is charged now.
 * - Downgrade: you keep what you paid for until the end of the period, then move to the cheaper plan.
 */
export function changeKind(current: PlanId, target: PlanId, trialing: boolean): ChangeKind {
  if (current === target) return "same";
  if (trialing) return "trial_switch";
  return RANK[target] > RANK[current] ? "upgrade_now" : "downgrade_at_end";
}

export type Preview = {
  kind: ChangeKind; from: PlanId; to: PlanId; interval: "month" | "year"; pricePence: number;
  amountNowPence: number | null; at: string | null; scheduled: { plan: PlanId; at: string } | null;
};

const gbp = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

/** Title, the plain-words explanation and the confirm button, for the confirmation dialog. */
export function confirmCopy(p: Preview): { title: string; lines: string[]; button: string } {
  const to = PLAN_NAME[p.to], from = PLAN_NAME[p.from];
  const price = `${gbp(p.pricePence)} a ${p.interval}`;
  switch (p.kind) {
    case "trial_switch":
      return { title: `Switch to ${to}?`, lines: [`Your free trial carries on until ${day(p.at)}. Nothing is charged today.`, `From ${day(p.at)}: ${price} on your saved card, unless you cancel before then.`], button: "Yes, switch" };
    case "upgrade_now": {
      const now = p.amountNowPence ?? 0;
      return {
        title: `Upgrade to ${to}?`,
        lines: [now > 0 ? `${gbp(now)} today on your saved card: the difference for the rest of this billing period.` : "Nothing extra to pay today.", `${to} starts straight away. From ${day(p.at)}: ${price}.`],
        button: now > 0 ? `Pay ${gbp(now)} and upgrade` : `Upgrade to ${to}`,
      };
    }
    case "downgrade_at_end":
      return { title: `Move to ${to} on ${day(p.at)}?`, lines: [`You keep ${from} until ${day(p.at)}; you've already paid for it.`, `From ${day(p.at)}: ${price}. You can change your mind before then.`], button: `Switch on ${day(p.at)}` };
    default:
      return { title: `You're already on ${to}`, lines: [], button: "Close" };
  }
}

/** "You're moving to Pro on 31 Dec 2026." */
export const scheduledText = (s: { plan: PlanId; at: string }) => `You're moving to ${PLAN_NAME[s.plan]} on ${day(s.at)}.`;
