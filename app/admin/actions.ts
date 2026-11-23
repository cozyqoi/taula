"use server";
import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";

export async function assignGuide(_state: string, data: FormData): Promise<string> {
  const actor = await currentUser();
  if (!actor || actor.role !== "Admin") return "forbidden";
  const id = data.get("userId");
  if (typeof id !== "string" || !id || id.length > 128) return "invalid";
  try {
    // Only promotion Tourist -> Guide is exposed. No public Admin assignment.
    const result = await db.user.updateMany({ where: { id, role: "Tourist" }, data: { role: "Guide" } });
    if (!result.count) return "invalid";
    revalidatePath("/admin");
    return "saved";
  } catch { return "unavailable"; }
}
