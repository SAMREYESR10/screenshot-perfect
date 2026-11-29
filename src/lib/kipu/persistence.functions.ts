import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";

import { readSession, writeSession } from "./persistence.server";
import { kipuStateSchema } from "./schema";

const COOKIE = "kipu_session";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The session id is issued here and kept in an http-only cookie; it never comes from input. */
function sessionId(create: boolean): string | null {
  const current = getCookie(COOKIE);
  if (current && UUID.test(current)) return current;
  if (!create) return null;
  const id = crypto.randomUUID();
  setCookie(COOKIE, id, {
    httpOnly: true,
    secure: true,
    sameSite: "none", // the preview iframe drops Lax cookies
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  return id;
}

/** The scenario this browser saved, or null to start from the initial one. */
export const loadKipuState = createServerFn({ method: "GET" }).handler(async () => {
  const id = sessionId(false);
  if (!id) return null;
  const parsed = kipuStateSchema.safeParse(await readSession(id));
  return parsed.success ? parsed.data : null;
});

export const saveKipuState = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ state: kipuStateSchema }).parse(data))
  .handler(async ({ data }) => {
    const id = sessionId(true);
    return { ok: id ? await writeSession(id, data.state) : false };
  });
