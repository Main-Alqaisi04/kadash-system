// Generates the PWA PNG icons into public/icons (run once: node scripts/gen-icons.mjs).
// Navy (#1E4F8F) background with a white building glyph (lucide "building").
import { ImageResponse } from "next/og.js";
import { createElement as h } from "react";
import { mkdirSync, writeFileSync } from "node:fs";

const NAVY = "#1E4F8F";
const glyph = (size) =>
  h(
    "svg",
    { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" },
    h("rect", { x: 4, y: 2, width: 16, height: 20, rx: 2 }),
    h("path", { d: "M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" }),
    ...["M8 6h.01", "M12 6h.01", "M16 6h.01", "M8 10h.01", "M12 10h.01", "M16 10h.01", "M8 14h.01", "M12 14h.01", "M16 14h.01"].map((d) =>
      h("path", { d, strokeWidth: 2.4 }),
    ),
  );

async function render(file, size, { maskable = false, rounded = true } = {}) {
  const inner = Math.round(size * (maskable ? 0.5 : 0.62));
  const img = new ImageResponse(
    h(
      "div",
      {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: NAVY,
          borderRadius: rounded && !maskable ? size * 0.22 : 0,
        },
      },
      glyph(inner),
    ),
    { width: size, height: size },
  );
  writeFileSync(file, Buffer.from(await img.arrayBuffer()));
  console.log("wrote", file);
}

mkdirSync("public/icons", { recursive: true });
await render("public/icons/icon-192.png", 192);
await render("public/icons/icon-512.png", 512);
await render("public/icons/maskable-512.png", 512, { maskable: true });
await render("src/app/apple-icon.png", 180, { rounded: false });
await render("src/app/icon.png", 64);
