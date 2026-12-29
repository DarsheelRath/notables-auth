import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import { Pool } from "@neondatabase/serverless";

export type Env = {
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
};

export function createAuth(env: Partial<Env>) {
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: new Pool({ connectionString: env.DATABASE_URL }),
    emailAndPassword: {
      enabled: true,
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
      },
    },
    account: {
      storeStateStrategy: "database",
    },
    plugins: [bearer()],
    trustedOrigins: [
      ...(env.BETTER_AUTH_URL ? [env.BETTER_AUTH_URL] : []),
      "http://localhost:8787",
      "notables://",
    ],
    advanced: {
      database: {
        generateId: "uuid",
      },
    },
  });
}

// Exported instance for Better Auth CLI commands (migrate / generate)
export const auth = createAuth({
  DATABASE_URL: process.env.DATABASE_URL,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
});
