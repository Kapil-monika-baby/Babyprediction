/// <reference lib="deno.ns" />
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json(500, { error: "Shared memories are temporarily unavailable." });
  let body: { token?: unknown };
  try { body = await req.json(); } catch { return json(400, { error: "This share link is invalid." }); }
  const token = typeof body.token === "string" ? body.token : "";
  if (!/^[0-9a-f]{64}$/i.test(token)) return json(404, { error: "This share link is invalid or has expired." });
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const tokenHash = await sha256Hex(token);
    // Query the share row and memory separately to avoid PostgREST relationship
    // embedding returning an unexpected array/null shape across schema versions.
    const { data: share, error: shareError } = await admin.from("memory_share_links")
      .select("id,memory_id,expires_at,revoked_at")
      .eq("token_hash", tokenHash).maybeSingle();
    if (shareError) throw shareError;
    if (!share || share.revoked_at) return json(404, { error: "This share link is invalid or has been revoked." });
    if (share.expires_at && new Date(share.expires_at).getTime() <= Date.now()) return json(410, { error: "This share link has expired." });
    const { data: item, error: memoryError } = await admin.from("memory_items")
      .select("id,kind,caption,occurred_on,milestone_type,deleted_at")
      .eq("id", share.memory_id).maybeSingle();
    if (memoryError) throw memoryError;
    if (!item || item.deleted_at) return json(404, { error: "This memory is no longer available." });
    const { data: mediaRows, error: mediaError } = await admin.from("memory_media")
      .select("storage_path,mime_type").eq("memory_id", item.id).order("created_at", { ascending: true }).limit(10);
    if (mediaError) throw mediaError;
    const media: Array<{ url: string; type: string }> = [];
    for (const row of mediaRows ?? []) {
      const { data: signed, error: signedError } = await admin.storage.from("memory-media").createSignedUrl(row.storage_path, 300);
      if (signedError) throw signedError;
      media.push({ url: signed.signedUrl, type: row.mime_type });
    }
    return json(200, { memory: { kind: item.kind, caption: item.caption, occurredOn: item.occurred_on, milestone: item.milestone_type, media } });
  } catch (error) {
    console.error("Shared memory resolution failed", error);
    return json(500, { error: "We could not open this memory. Please try again." });
  }
});
