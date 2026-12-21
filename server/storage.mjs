import { randomUUID } from "node:crypto";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "subhak-private";

export const storageEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

const safeName = (name) =>
  String(name || "file")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 80);

/**
 * Stores a validated base64 data URL in the private Supabase Storage bucket
 * when configured, or returns the validated data URL for local DB storage.
 */
export async function storePrivateFile({
  company,
  folder,
  name,
  type,
  dataUrl,
}) {
  if (!storageEnabled) {
    return { name, type, data: dataUrl, provider: "local" };
  }
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const bytes = Buffer.from(base64, "base64");
  const objectKey = `${company}/${folder}/${randomUUID()}-${safeName(name)}`;
  const uploadRes = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(BUCKET)}/${objectKey}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${SUPABASE_KEY}`,
        apikey: SUPABASE_KEY,
        "Content-Type": type,
        "x-upsert": "false",
      },
      body: bytes,
    },
  );
  if (!uploadRes.ok) {
    throw Object.assign(Error("Unable to upload file to private storage."), {
      status: 502,
    });
  }
  return {
    name,
    type,
    key: objectKey,
    bucket: BUCKET,
    provider: "supabase",
  };
}

/**
 * Generates a short-lived signed URL for an authorized user to download a private object.
 */
export async function signPrivateFile(attachment, expiresIn = 120) {
  if (!attachment || attachment.provider !== "supabase" || !attachment.key) {
    return attachment?.data || null;
  }
  if (!storageEnabled) return null;
  const res = await fetch(
    `${SUPABASE_URL}/storage/v1/object/sign/${encodeURIComponent(attachment.bucket || BUCKET)}/${attachment.key}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${SUPABASE_KEY}`,
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expiresIn }),
    },
  );
  if (!res.ok) return null;
  const body = await res.json();
  return body.signedURL ? `${SUPABASE_URL}/storage/v1${body.signedURL}` : null;
}
