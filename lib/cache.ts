// Render cache. Deno KV on Deploy (persistent across isolates); falls back to an
// in-memory Map only for local dev when KV is unavailable. Never rely on the Map
// in production — Deploy isolates restart and do not share memory.

let kv: Deno.Kv | null = null;
let memFallback: Map<string, string> | null = null;

async function store(): Promise<Deno.Kv | Map<string, string>> {
  if (kv) return kv;
  if (memFallback) return memFallback;
  try {
    kv = await Deno.openKv();
    return kv;
  } catch (err) {
    console.warn("Deno KV unavailable, using in-memory cache (dev only):", (err as Error).message);
    memFallback = new Map();
    return memFallback;
  }
}

export async function getCached(slug: string): Promise<string | null> {
  const s = await store();
  if (s instanceof Map) return s.get(slug) ?? null;
  const res = await s.get<string>(["article", slug]);
  return res.value ?? null;
}

export async function setCached(slug: string, html: string): Promise<void> {
  const s = await store();
  if (s instanceof Map) {
    s.set(slug, html);
    return;
  }
  await s.set(["article", slug], html);
}

export async function listCached(): Promise<string[]> {
  const s = await store();
  if (s instanceof Map) return [...s.keys()];
  const out: string[] = [];
  for await (const e of s.list<string>({ prefix: ["article"] })) {
    out.push(String(e.key[1]));
  }
  return out;
}
