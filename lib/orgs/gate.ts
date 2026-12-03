// Server-only: shared "who is calling and what may they do" check for org routes.
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { can, type Action } from "./core";
import { currentUser, orgFor } from "./server";

export async function orgGate(id: string, action: Action) {
  const user = await currentUser();
  if (!user) return { res: NextResponse.json({ error: "Please log in." }, { status: 401 }) } as const;
  const m = await orgFor(id, user.id);
  if (!m) return { res: NextResponse.json({ error: "Not found." }, { status: 404 }) } as const;
  if (!can(m.role, action)) return { res: NextResponse.json({ error: action === "edit" ? "Viewers can't change things. Ask an admin to make you a Member." : "Only admins and owners can do this." }, { status: 403 }) } as const;
  return { user, m } as const;
}

/** Only active team members can be made owners/assignees. */
export async function isActiveMember(orgId: string, userId: string | null) {
  if (!userId) return true;
  const { data } = await createAdminClient().from("org_members").select("status").eq("org_id", orgId).eq("user_id", userId).maybeSingle();
  return data?.status === "active";
}
