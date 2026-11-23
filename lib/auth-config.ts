import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import type { PrismaClient } from "@/generated/prisma/client";
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from "./password-policy";

export function createAuth(db: PrismaClient, options: { autoSignIn?: boolean } = {}) {
  return betterAuth({
    database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      autoSignIn: options.autoSignIn,
    },
    user: {
      additionalFields: {
        role: { type: ["Tourist", "Guide", "Admin"], defaultValue: "Tourist", input: false, required: false },
      },
    },
    databaseHooks: {
      user: { create: { before: async (user) => ({ data: { ...user, role: "Tourist" as const } }) } },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24, cookieCache: { enabled: false } },
    rateLimit: { enabled: true, window: 60, max: 30 },
  });
}
