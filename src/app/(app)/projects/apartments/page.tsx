import { redirect } from "next/navigation";

/** R1B 8: apartments live inside each project now. Old bookmarks and links land on the projects list. */
export default function ApartmentsMovedPage() {
  redirect("/projects");
}
