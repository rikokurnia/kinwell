import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { getDb, schema } from "@/db";
import { getAppUrl } from "./env";
import { UnauthorizedError } from "./http";

const globalForAuth = globalThis as unknown as {
  kinwellAuth?: ReturnType<typeof createAuth>;
};

function createAuth() {
  return betterAuth({
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL ?? getAppUrl(),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 8,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 14, // 14 days
      updateAge: 60 * 60 * 24, // refresh daily
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
      },
    },
    plugins: [nextCookies()],
  });
}

export function getAuth() {
  if (!globalForAuth.kinwellAuth) {
    globalForAuth.kinwellAuth = createAuth();
  }
  return globalForAuth.kinwellAuth;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
}

export async function getOptionalAuthenticatedUser(
  request?: Request
): Promise<AuthenticatedUser | null> {
  const auth = getAuth();
  const requestHeaders = request ? request.headers : await headers();
  const sessionResult = await auth.api.getSession({
    headers: requestHeaders,
  });

  if (!sessionResult?.user) {
    return null;
  }

  return {
    id: sessionResult.user.id,
    email: sessionResult.user.email,
    name: sessionResult.user.name,
    image: sessionResult.user.image ?? null,
  };
}

export async function requireAuthenticatedUser(
  request?: Request
): Promise<AuthenticatedUser> {
  const user = await getOptionalAuthenticatedUser(request);
  if (!user) {
    throw new UnauthorizedError("Please sign in to access your Kinwell account");
  }
  return user;
}
