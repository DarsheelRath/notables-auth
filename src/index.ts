import { Hono } from "hono";
import { cors } from "hono/cors";
import { neon } from "@neondatabase/serverless";
import { createAuth, type Env } from "./auth";

const app = new Hono<{ Bindings: Env }>();

app.use(
  "*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization", "Origin"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  })
);

// Starts Google OAuth inside the browser session so the state cookie is stored in the same cookie jar
app.get("/api/auth/google-start", async (c) => {
  const auth = createAuth(c.env);
  const res = await auth.api.signInSocial({
    body: {
      provider: "google",
      callbackURL: "notables://auth-callback",
    },
    asResponse: true,
  });

  const data = (await res.json()) as { url?: string };
  if (!data.url) {
    return c.text("Failed to get Google OAuth URL", 500);
  }

  const headers = new Headers();
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) {
    headers.set("set-cookie", setCookie);
  }
  headers.set("location", data.url);

  return new Response(null, { status: 302, headers });
});

// Handle all other Better Auth routes
app.on(["POST", "GET"], "/api/auth/*", (c) => {
  const auth = createAuth(c.env);
  return auth.handler(c.req.raw);
});

// Sync app-generated UUID v7 user ID to Neon
app.post("/api/users/profile", async (c) => {
  const auth = createAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const body = (await c.req.json()) as { id?: string };
  if (!body.id) {
    return c.json({ error: "id is required" }, 400);
  }

  const sql = neon(c.env.DATABASE_URL);
  await sql`
    INSERT INTO users (id)
    VALUES (${body.id}::uuid)
    ON CONFLICT (id) DO NOTHING
  `;

  return c.json({ ok: true, id: body.id });
});

// Save a note to Neon
app.post("/api/notes", async (c) => {
  const auth = createAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const body = (await c.req.json()) as {
    user_id: string;
    title?: string;
    content: string;
  };

  if (!body.user_id || body.content === undefined) {
    return c.json({ error: "user_id and content are required" }, 400);
  }

  const sql = neon(c.env.DATABASE_URL);
  const [created] = await sql`
    INSERT INTO notes (user_id, title, content)
    VALUES (${body.user_id}::uuid, ${body.title ?? ""}, ${body.content})
    RETURNING id, user_id, title, content, is_pinned, created_at, updated_at
  `;

  return c.json(created, { status: 201 });
});

export default app;
