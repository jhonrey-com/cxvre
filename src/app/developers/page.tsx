import React from "react";
import { Navbar } from "@/components/Navbar";
import { DeveloperDocsView } from "@/components/DeveloperDocsView";

export const metadata = {
  title: "Developer Guardrails & POS API Docs | CXVRE",
  description:
    "Documentation for CXVRE Merchant REST JSON polling, HMAC-SHA256 webhooks, SSE live streams, embeddable badges, and rate-limit guardrails.",
};

export default function PublicDevelopersPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />
      <main className="flex-1">
        <DeveloperDocsView isMerchantPortal={false} />
      </main>
    </div>
  );
}

