import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { DisplayPrefs } from "./display-prefs";

export const metadata: Metadata = { title: "حسابي" };

export default function AccountPage() {
  return (
    <>
      <PageHeader title="حسابي" description="بياناتك وإعدادات العرض على هذا الجهاز." />
      <DisplayPrefs />
    </>
  );
}
