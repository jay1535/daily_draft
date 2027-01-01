import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { uniqueUserSlug } from "@/lib/people";
import { prisma } from "@/lib/prisma";
import { clearLimit, ipFrom, rateLimit } from "@/lib/rate-limit";
import { credentialsSchema } from "@/lib/schemas/auth";
import "@/types/auth";

class TooManyAttempts extends CredentialsSignin {
  code = "rate_limited";
}

const googleId = process.env.AUTH_GOOGLE_ID;
const googleSecret = process.env.AUTH_GOOGLE_SECRET;
const githubId = process.env.AUTH_GITHUB_ID;
const githubSecret = process.env.AUTH_GITHUB_SECRET;

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  logger: {
    error(error) {
      const cause = error.cause as { err?: Error } | undefined;
      // A cookie from an older secret cannot be decrypted. Auth.js already drops it.
      if (
        error.name === "JWTSessionError" &&
        cause?.err?.message === "no matching decryption secret"
      ) {
        return;
      }
      console.error(`[auth][error] ${error.name}: ${error.message}`);
      if (cause?.err) console.error(cause.err);
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials, request) => {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const attempts = `login:${ipFrom(request.headers)}:${parsed.data.email}`;
        if (!rateLimit(attempts, 8, 15 * 60 * 1000)) throw new TooManyAttempts();
        const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
        if (!user || user.banned || user.passwordHash.startsWith("oauth:")) return null;
        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;
        clearLimit(attempts);
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
        };
      },
    }),
    ...(googleId && googleSecret
      ? [Google({ clientId: googleId, clientSecret: googleSecret })]
      : []),
    ...(githubId && githubSecret
      ? [GitHub({ clientId: githubId, clientSecret: githubSecret })]
      : []),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (!account || account.provider === "credentials") return true;
      const email = user.email?.toLowerCase();
      if (!email) return false;
      if (
        account.provider === "google" &&
        (profile as { email_verified?: boolean } | undefined)?.email_verified === false
      ) {
        return false;
      }
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing?.banned) return false;
      if (!existing) {
        const name = user.name?.trim() || email.split("@")[0] || "Reader";
        await prisma.user.create({
          data: {
            email,
            name,
            slug: await uniqueUserSlug(name),
            image: user.image,
            passwordHash: `oauth:${crypto.randomUUID()}`,
            role: "USER",
          },
        });
      } else if (user.image && existing.image !== user.image) {
        await prisma.user.update({
          where: { id: existing.id },
          data: { image: user.image },
        });
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (account?.provider === "credentials" && user) {
        token.sub = user.id;
        token.role = user.role;
        return token;
      }
      const email = (user?.email ?? token.email)?.toLowerCase();
      if (email && account && account.provider !== "credentials") {
        const dbUser = await prisma.user.findUnique({ where: { email } });
        if (dbUser) {
          token.sub = dbUser.id;
          token.role = dbUser.role;
          token.name = dbUser.name;
          token.email = dbUser.email;
          token.picture = dbUser.image;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.role = token.role ?? "USER";
      }
      return session;
    },
  },
});