import { MessageCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { waUrl } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

/** «إرسال عبر واتساب»: opens WhatsApp with the text ready. Nothing is sent from the server. */
export function WhatsAppButton({ text, phone, label = "إرسال عبر واتساب", size = "default", className }: { text: string; phone?: string | null; label?: string; size?: "default" | "sm"; className?: string }) {
  return (
    <a href={waUrl(text, phone)} target="_blank" rel="noopener noreferrer" data-whatsapp className={cn(buttonVariants({ variant: "outline", size }), "border-[#25d366]/50 text-[#128c7e]", className)}>
      <MessageCircle className={size === "sm" ? "size-4" : "size-5"} />
      {label}
    </a>
  );
}
