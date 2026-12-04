import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";
import { prepareProductImage } from "@/lib/product-image";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Admin only" }, { status: 403 });
    }
  } else {
    const { role } = await getAuthContext();
    if (role !== "admin") {
      return NextResponse.json({ error: "Admin only" }, { status: 403 });
    }
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Connect Supabase to upload images." }, { status: 503 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose an image" }, { status: 400 });
  }
  if (file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "Image must be 8 MB or smaller." }, { status: 400 });
  }

  let prepared;
  try {
    prepared = await prepareProductImage(Buffer.from(await file.arrayBuffer()), {
      removeBackground: form.get("removeBackground") === "1",
    });
  } catch (error) {
    const message = error instanceof Error && error.message === "Could not remove the background" ? error.message : "Could not read that image";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const admin = createAdminClient();
  const baseName = file.name.replace(/[^a-zA-Z0-9.]/g, "-").replace(/\.[^.]+$/, "") || "photo";
  const extension = prepared.contentType === "image/png" ? "png" : "jpg";
  const path = `${crypto.randomUUID()}-${baseName}.${extension}`;
  const { error } = await admin.storage.from("product-images").upload(path, prepared.bytes, {
    contentType: prepared.contentType,
    upsert: false,
  });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { data } = admin.storage.from("product-images").getPublicUrl(path);
  return NextResponse.json({ url: data.publicUrl });
}
