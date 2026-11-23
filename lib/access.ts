import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { db } from "./db";
import type { Role } from "@/generated/prisma/client";

// Query the current database role on every protected request. Never trust client fields.
export async function currentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  return db.user.findUnique({ where: { id: session.user.id }, select: {
    id: true, name: true, email: true, role: true, createdAt: true,
  } });
}

export async function requireUser(role?: Role) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (role && user.role !== role) redirect("/account?notice=forbidden");
  return user;
}
