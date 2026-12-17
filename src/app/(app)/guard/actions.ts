"use server";

import { revalidatePath } from "next/cache";
import { ActionError, check, userAction, type ActionResult } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { storeThumb } from "@/lib/uploads";

const text = (v: unknown) => String(v ?? "").trim();
const everyone = () => true;

/** One tap: a load / vehicle entered or left the site. The optional photo (plate, load) is attached to the row afterwards. */
export async function logSiteAction(form: FormData): Promise<ActionResult> {
  return userAction(everyone, async ({ supabase }) => {
    const project = text(form.get("project"));
    const direction = text(form.get("direction"));
    if (!/^[0-9a-f-]{36}$/i.test(project)) throw new ActionError("اختر المشروع.");
    const res = check(await supabase.rpc("log_site", { p_project: project, p_direction: direction, p_subject: text(form.get("subject")), p_note: text(form.get("note")) || null }));
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) {
      if (!photo.type.startsWith("image/") || photo.size > 5 * 1024 * 1024) throw new ActionError("الصورة غير صالحة.");
      const admin = createAdminClient();
      const path = `site/${res.data}/photo.${(photo.type.split("/")[1] || "jpg").replace(/[^a-z0-9]/gi, "")}`;
      const up = await admin.storage.from("transfer-photos").upload(path, Buffer.from(await photo.arrayBuffer()), { contentType: photo.type });
      if (!up.error) {
        await storeThumb(admin, "transfer-photos", path, form.get("thumb"));
        await admin.from("site_logs").update({ photo_path: path }).eq("id", res.data as string);
      }
    }
    revalidatePath("/guard");
  });
}
