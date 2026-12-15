/**
 * V3: photos are compressed ON THE PHONE before upload (about 300 KB, longest side 1600 px) and a small thumbnail
 * (about 20 KB) is made for lists. Browser only. A file that cannot be decoded is returned unchanged.
 */
const TARGET = 300 * 1024;

async function decode(file: File): Promise<{ w: number; h: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void } | null> {
  try {
    if ("createImageBitmap" in window) {
      const bmp = await createImageBitmap(file);
      return { w: bmp.width, h: bmp.height, draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h) };
    }
  } catch {
    /* fall through to <img> */
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight, draw: (ctx, w, h) => { ctx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url); } });
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

async function render(file: File, maxSide: number, target: number, startQuality: number): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const src = await decode(file);
  if (!src) return file;
  let scale = Math.min(1, maxSide / Math.max(src.w, src.h));
  let best: Blob | null = null;
  for (let round = 0; round < 4; round++) {
    const w = Math.max(1, Math.round(src.w * scale));
    const h = Math.max(1, Math.round(src.h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    src.draw(ctx, w, h);
    for (let q = startQuality; q >= 0.4; q -= 0.1) {
      const b = await toBlob(canvas, q);
      if (b && (!best || b.size < best.size)) best = b;
      if (b && b.size <= target) return new File([b], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
    scale *= 0.8;
  }
  return best ? new File([best], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
}

/** The photo to upload: ~300 KB. */
export const compressImage = (file: File) => render(file, 1600, TARGET, 0.8);
/** The small copy for lists: ~20 KB. */
export const makeThumbnail = (file: File) => render(file, 240, 25 * 1024, 0.7);

/** Everything a form needs for one photo: the compressed picture (~300 KB) and its list thumbnail (~25 KB). */
export async function prepareImage(file: File): Promise<{ photo: File; thumb: File }> {
  const [photo, thumb] = await Promise.all([compressImage(file), makeThumbnail(file)]);
  return { photo, thumb };
}
