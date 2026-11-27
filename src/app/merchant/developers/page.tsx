import React from "react";
import { Navbar } from "@/components/Navbar";
import { DeveloperDocsView } from "@/components/DeveloperDocsView";

export const metadata = {
  title: "Merchant API Guardrails & Integration Modes | CXVRE",
  description:
    "Merchant portal guide to configuring scoped API keys, IP allowlists, daily quotas, HMAC webhooks, SSE streams, and availability badges.",
};

export default function MerchantDevelopersPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />
      <main className="flex-1">
        <DeveloperDocsView isMerchantPortal={true} />
      </main>
    </div>
  );
}

