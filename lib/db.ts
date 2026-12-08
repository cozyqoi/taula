import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
// Match Prisma's schema URL parameter for both generated and raw SQL queries.
const databaseSchema=new URL(process.env.DATABASE_URL??"postgresql://localhost/taula").searchParams.get("schema")??"public";
if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(databaseSchema))throw new Error("Invalid database schema");
export const db = globalForPrisma.prisma ?? new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, options:`-c search_path=${databaseSchema}` },{schema:databaseSchema}),
});
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
