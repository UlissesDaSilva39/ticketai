import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import type { Question } from "@/lib/surveys/catalog";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = Array.isArray(v) ? v.join("; ") : v === undefined || v === null ? "" : String(v);
  // Quote every cell; neutralise spreadsheet formulas (=, +, -, @) so the file is safe to open.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

// GET /api/admin/surveys/<id>/export → CSV of all answers (admins only).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdmin();
  if ("response" in gate) return gate.response;
  const { id } = await params;
  const admin = createAdminClient();
  const { data: s } = await admin.from("surveys").select("slug, questions").eq("id", id).maybeSingle();
  if (!s) return NextResponse.json({ error: "Survey not found." }, { status: 404 });
  const { data: rows } = await admin.from("survey_responses").select("answers, role, page, created_at").eq("survey_id", id).order("created_at").limit(50000);
  const qs = s.questions as Question[];
  const lines = [
    ["Date", "Role", "Page", ...qs.map((q) => q.label)].map(cell).join(","),
    ...(rows ?? []).map((r) => [r.created_at, r.role ?? "guest", r.page ?? "", ...qs.map((q) => (r.answers as Record<string, unknown>)[q.id])].map(cell).join(",")),
  ];
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="grid-survey-${s.slug}.csv"`, "Cache-Control": "no-store" },
  });
}
