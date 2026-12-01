"use server";
declare const supabase: { auth: { getUser: () => Promise<unknown> } };
declare const prisma: { $queryRawUnsafe: (q: string) => Promise<unknown> };

// ruleid: grid-server-action-without-auth
export async function deleteEverything(id: string) {
  return prisma.$queryRawUnsafe("delete from tracks where id = " + id);
}

// ok: grid-server-action-without-auth
export async function updateBio(bio: string) {
  const user = await supabase.auth.getUser();
  return { user, bio };
}

export async function search(term: string) {
  await supabase.auth.getUser();
  // ruleid: grid-sql-string-concat
  return prisma.$queryRawUnsafe(`select * from profiles where name = '${term}'`);
}
