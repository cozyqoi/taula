import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
export async function GET() {
  const actor = await currentUser();
  if (!actor || actor.role !== "Admin") return Response.json({ code: "FORBIDDEN" }, { status: actor ? 403 : 401 });
  return Response.json(await db.user.findMany({
    select: { id: true, name: true, email: true, role: true }, orderBy: { createdAt: "desc" }, take: 100,
  }), { headers: { "Cache-Control": "no-store" } });
}
