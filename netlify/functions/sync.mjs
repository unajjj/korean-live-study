import { getStore } from "@netlify/blobs";

// Cloud backup for the Korean live-study site. One JSON blob holds
// everything the page syncs (imported videos + subtitles, vocab,
// progress, feedback, lexicon corrections, columns, notes).
// The user sets her own sync passphrase in the page (stored only on
// her device, never shipped in source). The server hashes it and
// uses the hash as the storage namespace, so only someone who knows
// the passphrase can read or overwrite her backup.
async function namespaceFor(pass) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("krlive-sync:" + pass),
  );
  return (
    "backup:" +
    [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 40)
  );
}

export default async (req) => {
  const pass = req.headers.get("x-sync-pass") || "";
  if (pass.length < 6) {
    return new Response("passphrase required", { status: 401 });
  }
  const blobKey = await namespaceFor(pass);
  const store = getStore({ name: "krlive-sync", consistency: "strong" });
  if (req.method === "GET") {
    const value = await store.get(blobKey, { type: "json" });
    return Response.json(value || { empty: true });
  }
  if (req.method === "PUT" || req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch {
      return new Response("bad json", { status: 400 });
    }
    if (!body || (!body.data && !body.gz)) {
      return new Response("bad payload", { status: 400 });
    }
    body.updatedAt = Date.now();
    await store.setJSON(blobKey, body);
    return Response.json({ ok: true, updatedAt: body.updatedAt });
  }
  return new Response("method not allowed", { status: 405 });
};

export const config = { path: "/api/sync" };
