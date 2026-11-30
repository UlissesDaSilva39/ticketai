// Plain module: contact form topics (shared by the form and the server).
export const CONTACT_TOPICS = [
  { id: "general", label: "General question" },
  { id: "account", label: "My account or login" },
  { id: "payments", label: "Payments, payouts or refunds" },
  { id: "licensing", label: "Licensing" },
  { id: "advertising", label: "Advertising or partnerships" },
  { id: "press", label: "Press" },
  { id: "safety", label: "Report abuse or a safety issue" },
  { id: "legal", label: "Copyright, privacy or legal request" },
] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number]["id"];
export const isContactTopic = (v: unknown): v is ContactTopic => CONTACT_TOPICS.some((t) => t.id === v);
