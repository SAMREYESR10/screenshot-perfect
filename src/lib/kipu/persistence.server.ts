import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";

/**
 * Storage for the simulated scenario, one row per browser session. The table has no
 * browser-facing access at all, so every read and write goes through here.
 */

export async function readSession(id: string): Promise<unknown> {
  const { data, error } = await supabaseAdmin
    .from("kipu_sessions")
    .select("state")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("kipu_sessions read failed", error.message);
    return null;
  }
  return data?.state ?? null;
}

export async function writeSession(id: string, state: unknown): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from("kipu_sessions")
    .upsert({ id, state: state as Json, updated_at: new Date().toISOString() });
  if (error) console.error("kipu_sessions write failed", error.message);
  return !error;
}
