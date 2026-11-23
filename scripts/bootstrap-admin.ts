import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

// Requires direct, trusted operator access to DATABASE_URL. No HTTP endpoint.
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !process.env.DATABASE_URL) throw new Error("Usage: npm run admin:bootstrap -- your@email.com (DATABASE_URL required)");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw new Error("Register this account first. No account or password was created.");
  await db.user.update({ where: { id: user.id }, data: { role: "Admin" } });
  console.log("Administrator role assigned to the registered account.");
} finally { await db.$disconnect(); }
