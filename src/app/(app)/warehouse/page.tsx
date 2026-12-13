import { redirect } from "next/navigation";
import { requireScreen } from "@/lib/auth";

/** /warehouse opens the first warehouse screen the user may use. */
export default async function Page() {
  const user = await requireScreen("warehouse.receive", "warehouse.issue", "warehouse.returns", "warehouse.stock");
  const first = ["receive", "issue", "returns", "stock"].find((k) => user.isAdmin || user.access.has(`warehouse.${k}`));
  redirect(`/warehouse/${first ?? "stock"}`);
}
