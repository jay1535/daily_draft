"use server";

import bcrypt from "bcryptjs";
import { captchaFrom, verifyHuman } from "@/lib/human";
import { uniqueUserSlug } from "@/lib/people";
import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/schemas/auth";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Check the form";
}

export async function registerUser(input: unknown): Promise<ActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  if (!(await rateLimit(`register:${await clientIp()}`, 5, 60 * 60 * 1000))) {
    return { ok: false, error: "Too many sign-ups from this network. Try again later." };
  }
  if (!(await verifyHuman(captchaFrom(input)))) {
    return { ok: false, error: "Complete the security check and try again." };
  }
  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) return { ok: false, error: "An account with that email already exists" };
  await prisma.user.create({
    data: {
      name: parsed.data.name,
      slug: await uniqueUserSlug(parsed.data.name),
      email: parsed.data.email,
      passwordHash: await bcrypt.hash(parsed.data.password, 10),
      role: "USER",
    },
  });
  return { ok: true };
}
