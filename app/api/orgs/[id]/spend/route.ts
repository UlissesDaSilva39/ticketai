import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { can } from "@/lib/orgs/core";
import { orgGate } from "@/lib/orgs/gate";
import { logOrg } from "@/lib/orgs/server";
import { SPEND_COLS, deciders, limitsFor, monthSpend, settingsFor } from "@/lib/orgs/admin-server";
import { budgetUse, gbp, isSpendKind, needsApproval, parsePounds, wouldGoOver } from "@/lib/orgs/spend";
import { notifyServer } from "@/lib/notify-server";

export const dynamic = "force-dynamic";

// GET /api/orgs/<id>/spend?status=waiting : admins see every request, members see their own.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "view");
  if ("res" in g) return g.res;
  const status = req.nextUrl.searchParams.get("status");
  let q = createAdminClient().from("org_spend_requests").select(SPEND_COLS).eq("org_id", g.m.org.id).order("created_at", { ascending: false }).limit(200);
  if (!can(g.m.role, "manage_team")) q = q.eq("requester_id", g.user.id);
  if (status && ["waiting", "approved", "declined", "cancelled"].includes(status)) q = q.eq("status", status);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: "Couldn't load requests." }, { status: 500 });
  return NextResponse.json({ requests: data ?? [] });
}

// POST /api/orgs/<id>/spend { kind, title, amount, needed_by?, note? } : a member asks to spend the team's money.
// Within their limit it's approved straight away (and logged); otherwise admins are asked.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await orgGate((await params).id, "edit");
  if ("res" in g) return g.res;
  const b = await req.json().catch(() => ({}));
  if (!isSpendKind(b.kind)) return NextResponse.json({ error: "Choose what it's for." }, { status: 400 });
  const title = typeof b.title === "string" ? b.title.trim().replace(/\s+/g, " ").slice(0, 140) : "";
  if (title.length < 2) return NextResponse.json({ error: "Say what it's for, e.g. “DJ for Sat 14 March”." }, { status: 400 });
  const amount = parsePounds(b.amount);
  if (!amount) return NextResponse.json({ error: "Enter an amount in pounds, e.g. 420." }, { status: 400 });
  const needed = typeof b.needed_by === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.needed_by) ? b.needed_by : null;
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) || null : null;
  const admin = createAdminClient();
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from("org_spend_requests").select("id", { count: "exact", head: true }).eq("org_id", g.m.org.id).eq("requester_id", g.user.id).gte("created_at", since);
  if ((count ?? 0) >= 30) return NextResponse.json({ error: "That's a lot of requests for one day. Try again tomorrow." }, { status: 429 });

  const s = await settingsFor(g.m.org.id);
  const limit = (await limitsFor(g.m.org.id, s))(g.user.id, g.m.role);
  const used = budgetUse(await monthSpend(g.m.org.id), s.monthly_budget_pence);
  // Over the monthly budget always goes to an admin, even within a personal limit.
  const ask = needsApproval(g.m.role, b.kind, amount, limit, s) || (!can(g.m.role, "manage_team") && wouldGoOver(used.spent, amount, s.monthly_budget_pence));
  const now = new Date().toISOString();
  const row = {
    org_id: g.m.org.id, requester_id: g.user.id, kind: b.kind, title, amount_pence: amount, needed_by: needed, note,
    status: ask ? "waiting" : "approved", auto_approved: !ask, decided_by: ask ? null : g.user.id, decided_at: ask ? null : now, decision_note: null, created_at: now,
  };
  const { data, error } = await admin.from("org_spend_requests").insert(row).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Couldn't save the request." }, { status: 500 });
  await logOrg(g.m.org.id, g.user.id, ask ? "spend.request" : "spend.auto", null, { title, amount_pence: amount, kind: b.kind, request_id: data.id });
  if (ask) {
    const who = await deciders(g.m.org.id, g.user.id);
    await Promise.all(who.map((u) => notifyServer({ userId: u, type: "messages", title: `Approval needed in ${g.m.org.name}`, body: `${title} · ${gbp(amount)}`, href: `/business/admin?org=${g.m.org.slug}&tab=approvals` })));
  }
  return NextResponse.json({ ok: true, id: data.id, status: row.status, limit_pence: limit, over_budget: wouldGoOver(used.spent, amount, s.monthly_budget_pence) });
}
