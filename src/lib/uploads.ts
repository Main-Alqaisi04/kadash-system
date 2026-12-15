/** V3: every photo is stored with a small thumbnail next to it (same name + ".thumb.jpg"), used in lists. */
export const thumbPath = (path: string) => `${path.replace(/\.[a-z0-9]+$/i, "")}.thumb.jpg`;

type Storage = { storage: { from: (b: string) => { upload: (p: string, body: Buffer, o: { contentType: string }) => Promise<{ error: unknown }> } } };

/** Stores the thumbnail the phone made. Best effort: a missing or odd thumbnail never fails the operation. */
export async function storeThumb(admin: Storage, bucket: string, path: string, thumb: unknown): Promise<void> {
  if (!(thumb instanceof File) || thumb.size === 0 || thumb.size > 200 * 1024 || !thumb.type.startsWith("image/")) return;
  try {
    await admin.storage.from(bucket).upload(thumbPath(path), Buffer.from(await thumb.arrayBuffer()), { contentType: "image/jpeg" });
  } catch {
    /* the full photo is already stored; lists fall back to it */
  }
}
