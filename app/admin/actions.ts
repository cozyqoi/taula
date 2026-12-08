"use server";
import { currentUser } from "@/lib/access";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { activeBookingStatuses } from "@/lib/hike-shared";

async function changeRole(data: FormData, role: "Guide" | "Tourist"): Promise<string> {
  const actor = await currentUser();
  if (!actor || actor.role !== "Admin") return "forbidden";
  const id = data.get("userId");
  if (typeof id !== "string" || !id || id.length > 128) return "roleInvalid";
  try {
    const result = await db.$transaction(async tx => {
      // Serialize role changes and profile publication. Recheck the actor under the lock.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${actor.id}, ${id}) ORDER BY id FOR UPDATE`;
      if ((await tx.user.findUnique({where:{id:actor.id},select:{role:true}}))?.role !== "Admin") return "forbidden";
      const target = await tx.user.findUnique({where:{id},select:{role:true}});
      if (target?.role !== (role === "Guide" ? "Tourist" : "Guide")) return "roleInvalid";
      if (role === "Tourist") {
        // Booking mutations lock the same hikes: a concurrent join either blocks demotion
        // or observes the draft status after demotion. No bookings or events are deleted.
        await tx.$queryRaw`SELECT id FROM "Hike" WHERE "guideId" = ${id} ORDER BY id FOR UPDATE`;
        const now = new Date();
        if (await tx.hike.count({where:{guideId:id,startsAt:{gt:now},bookings:{some:{status:{in:[...activeBookingStatuses]}}}}})) return "activeHikes";
        await tx.guideProfile.updateMany({where:{userId:id,status:"PUBLISHED"},data:{status:"DRAFT"}});
        await tx.hike.updateMany({where:{guideId:id,startsAt:{gt:now},status:"PUBLISHED"},data:{status:"DRAFT"}});
      }
      await tx.user.update({where:{id},data:{role}});
      return role === "Guide" ? "saved" : "touristSaved";
    });
    if (result === "saved" || result === "touristSaved") revalidatePath("/", "layout");
    return result;
  } catch { return "unavailable"; }
}

export async function assignGuide(_state: string, data: FormData): Promise<string> {
  return changeRole(data, "Guide");
}

export async function makeTourist(_state: string, data: FormData): Promise<string> {
  return changeRole(data, "Tourist");
}
