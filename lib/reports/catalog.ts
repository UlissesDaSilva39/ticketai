// What members can report, and why. Values match the checks on content_reports.
export const REPORT_TARGETS = ["post", "comment", "profile", "listing", "gear", "event", "message", "review", "licence"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = [
  { id: "spam", label: "Spam or misleading" },
  { id: "scam", label: "Scam or fraud" },
  { id: "harassment", label: "Harassment or bullying" },
  { id: "hate", label: "Hate speech" },
  { id: "nudity", label: "Nudity or sexual content" },
  { id: "violence", label: "Violence or threats" },
  { id: "copyright", label: "Uses my music or work without permission" },
  { id: "impersonation", label: "Pretending to be someone else" },
  { id: "counterfeit", label: "Fake or stolen item" },
  { id: "other", label: "Something else" },
  // Licensed tracks ("Report a rights problem")
  { id: "rights_owner", label: "This is my track (or my client's)" },
  { id: "rights_sample", label: "It uses my sample without permission" },
  { id: "rights_exclusive", label: "It's signed exclusively to a label or library" },
] as const;
/** The reasons offered on "Report a rights problem" for a licensed track. */
export const RIGHTS_REASONS = ["rights_owner", "rights_sample", "rights_exclusive", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["id"];

export const reasonLabel = (id: string) => REPORT_REASONS.find((r) => r.id === id)?.label ?? id;

export function checkReport(b: { targetType?: unknown; targetId?: unknown; reason?: unknown; details?: unknown }) {
  const targetType = REPORT_TARGETS.find((t) => t === b.targetType);
  if (!targetType) return { error: "Pick what you're reporting." } as const;
  const targetId = typeof b.targetId === "string" ? b.targetId.trim() : "";
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(targetId)) return { error: "That item can't be reported." } as const;
  const reason = REPORT_REASONS.find((r) => r.id === b.reason)?.id;
  if (!reason) return { error: "Pick a reason." } as const;
  const details = typeof b.details === "string" ? b.details.trim().slice(0, 1000) : "";
  if (reason === "other" && details.length < 5) return { error: "Tell us a little about the problem." } as const;
  if (targetType === "licence" && !(RIGHTS_REASONS as readonly string[]).includes(reason)) return { error: "Pick a rights reason." } as const;
  if (targetType === "licence" && details.length < 10) return { error: "Tell us a little more (for example which sample, and a link to the original)." } as const;
  return { targetType, targetId, reason, details: details || null } as const;
}

/** Where an admin can see the reported item. */
export function targetHref(type: string, id: string, extra?: { username?: string | null }) {
  switch (type) {
    case "post": return `/post/${id}`;
    case "profile": return extra?.username ? `/u/${extra.username}` : null;
    case "gear": return `/marketplace/gear/${id}`;
    case "event": return `/event/${id}`;
    case "review": return `/admin/reviews/${id}`;
    case "licence": return `/licensing/deal/${id}`;
    default: return null;
  }
}
