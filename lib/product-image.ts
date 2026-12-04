import { spawn } from "node:child_process";
import path from "node:path";
import sharp from "sharp";

const MAX_EDGE = 1600;

function cutOut(png: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(process.cwd(), "lib", "remove-product-background.mjs")], {
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
    });
    const out: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("Could not remove the background"));
    }, 90_000);
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.on("error", () => {
      clearTimeout(timer);
      reject(new Error("Could not remove the background"));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && out.length) resolve(Buffer.concat(out));
      else reject(new Error("Could not remove the background"));
    });
    child.stdin.end(png);
  });
}

export async function prepareProductImage(input: Buffer, options?: { removeBackground?: boolean }) {
  let resized: Buffer;
  try {
    resized = await sharp(input, { failOn: "none", limitInputPixels: 24_000_000 })
      .rotate()
      .resize({
        width: MAX_EDGE,
        height: MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } catch {
    throw new Error("Could not read that image");
  }

  if (!options?.removeBackground) {
    const bytes = await sharp(resized).jpeg({ quality: 80 }).toBuffer();
    return { bytes, contentType: "image/jpeg" as const };
  }

  const bytes = await cutOut(resized);
  return { bytes, contentType: "image/png" as const };
}
