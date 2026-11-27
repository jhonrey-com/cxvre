"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Flag, ShieldAlert, CheckCircle2, Search, AlertCircle } from "lucide-react";
import { Navbar } from "@/components/Navbar";

interface StoreSearchResult {
  id: string;
  name: string;
  address: string;
  city?: string;
}

function TakedownFilingContent() {
  const searchParams = useSearchParams();
  const initialStoreId = searchParams.get("storeId") || "";

  const [storeQuery, setStoreQuery] = useState("");
  const [storeResults, setStoreResults] = useState<StoreSearchResult[]>([]);
  const [selectedStore, setSelectedStore] = useState<StoreSearchResult | null>(null);

  const [reporterName, setReporterName] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [authority, setAuthority] = useState("Property / Brand Owner");
  const [violationType, setViolationType] = useState("FICTITIOUS_LOCATION");
  const [grounds, setGrounds] = useState("");
  const [evidenceLinks, setEvidenceLinks] = useState("");
  const [swornDeclaration, setSwornDeclaration] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);

  // Context Auto-Fill when ?storeId=... is provided
  useEffect(() => {
    if (!initialStoreId) return;
    fetch(`/api/stores?limit=50`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.stores)) {
          const match = (data.stores as StoreSearchResult[]).find(
            (s) => s.id === initialStoreId
          );
          if (match) {
            setSelectedStore(match);
          }
        }
      })
      .catch(() => {
        // ignore
      });
  }, [initialStoreId]);

  // Searchable store selector when accessed directly
  useEffect(() => {
    const q = storeQuery.trim();
    if (!q || selectedStore) {
      setStoreResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/stores?q=${encodeURIComponent(q)}&limit=8`)
        .then((r) => r.json())
        .then((data) => {
          if (data?.success && Array.isArray(data.stores)) {
            setStoreResults(data.stores);
          }
        })
        .catch(() => setStoreResults([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [storeQuery, selectedStore]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStore) {
      setSubmitError("Please select the target establishment listing.");
      return;
    }
    if (!swornDeclaration) {
      setSubmitError("You must affirm the sworn good-faith declaration.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");
    try {
      const detailedReason = `[${violationType}] (${authority}) ${grounds.trim()}${
        evidenceLinks.trim() ? ` | Evidence: ${evidenceLinks.trim()}` : ""
      }`;

      const res = await fetch("/api/stores/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: selectedStore.id,
          reporterName: reporterName.trim(),
          reporterContact: reporterEmail.trim(),
          reason: violationType,
          details: detailedReason,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed submitting takedown notice.");
      }
      setSubmittedTicket(data.reportId || `TDN-${Date.now()}`);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Failed submitting notice.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />

      <main className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-12 lg:px-8 space-y-8 flex-1">
        <div className="space-y-3">
          <Link
            href="/legal/safety"
            className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 dark:hover:text-white transition font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Platform Safety Guidelines</span>
          </Link>

          <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
            Takedown &amp; Dispute Filing Portal
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
            Submit a formal notice under Republic Act No. 11967 (Internet Transactions Act of 2023) for trademark infringement, unauthorized listing, fictitious location, or safety violations.
          </p>
        </div>

        {submittedTicket ? (
          <div className="bento-card-static p-8 space-y-4 text-center">
            <CheckCircle2 className="w-10 h-10 text-[#5B8266] mx-auto" />
            <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white">
              Takedown Notice Logged
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-400 max-w-md mx-auto">
              Your formal notice has been queued for expedited 24-hour Safe Harbor review. Reference ID:{" "}
              <span className="font-mono font-bold text-[#C26D53]">{submittedTicket}</span>
            </p>
            <div className="pt-2">
              <Link href="/" className="btn-alabaster px-6 py-2.5 text-xs font-semibold inline-block">
                Return to Discovery
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bento-card-static p-6 sm:p-8 space-y-6">
            {submitError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* 1. Target Store / Listing */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-stone-800 dark:text-stone-200 block">
                1. Target Store / Listing
              </label>
              {selectedStore ? (
                <div className="p-3.5 rounded-2xl bg-stone-100 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-stone-900 dark:text-white truncate">
                      {selectedStore.name}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                      ID: <span className="font-mono">{selectedStore.id}</span> • {selectedStore.address}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStore(null);
                      setStoreQuery("");
                    }}
                    className="text-xs font-semibold text-[#C26D53] hover:underline shrink-0 cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={storeQuery}
                    onChange={(e) => setStoreQuery(e.target.value)}
                    placeholder="Search establishment name, city, or ID..."
                    className="w-full pl-10 pr-4 py-2.5 text-xs pill-input"
                  />
                  {storeResults.length > 0 && (
                    <div className="mt-2 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#171615] divide-y divide-stone-100 dark:divide-white/[0.06] overflow-hidden shadow-lg">
                      {storeResults.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setSelectedStore(s);
                            setStoreResults([]);
                          }}
                          className="w-full px-4 py-2.5 text-left hover:bg-stone-50 dark:hover:bg-white/[0.04] transition cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-stone-900 dark:text-white">
                            {s.name}
                          </p>
                          <p className="text-[11px] text-stone-500 truncate">{s.address}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2. Reporter Identity & Authority */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  2. Reporter Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Full legal name"
                  className="w-full px-3.5 py-2 text-xs pill-input"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Contact Email / Phone *
                </label>
                <input
                  type="text"
                  required
                  value={reporterEmail}
                  onChange={(e) => setReporterEmail(e.target.value)}
                  placeholder="legal@company.ph"
                  className="w-full px-3.5 py-2 text-xs pill-input"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Authority / Standing *
                </label>
                <select
                  value={authority}
                  onChange={(e) => setAuthority(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs pill-input bg-white dark:bg-[#1A1918]"
                >
                  <option value="Property / Brand Owner">Property / Brand Owner</option>
                  <option value="Authorized Legal Representative">Authorized Legal Representative</option>
                  <option value="Affected Consumer">Affected Consumer</option>
                  <option value="Regulatory / Government Officer">Regulatory / Government Officer</option>
                </select>
              </div>
            </div>

            {/* 3. Violation Type & Detailed Grounds */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  3. Violation Category *
                </label>
                <select
                  value={violationType}
                  onChange={(e) => setViolationType(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs pill-input bg-white dark:bg-[#1A1918]"
                >
                  <option value="FICTITIOUS_LOCATION">Non-Existent or Fictitious Physical Location</option>
                  <option value="TRADEMARK_IMPERSONATION">Trademark Infringement / Brand Impersonation</option>
                  <option value="DECEPTIVE_CONTACT">Deceptive Contact or Fraudulent Listing Details</option>
                  <option value="PROHIBITED_ACTIVITY">Unlawful, Unsafe, or Prohibited Services</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  4. Detailed Grounds *
                </label>
                <textarea
                  required
                  rows={4}
                  value={grounds}
                  onChange={(e) => setGrounds(e.target.value)}
                  placeholder="Describe the specific factual basis for this takedown or dispute..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#1A1918] focus:outline-none focus:ring-2 focus:ring-[#C26D53]/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  5. Supporting Evidence Links (Optional)
                </label>
                <input
                  type="text"
                  value={evidenceLinks}
                  onChange={(e) => setEvidenceLinks(e.target.value)}
                  placeholder="https://... (DTI/SEC registration, IPOPHL mark, or photo proof URL)"
                  className="w-full px-3.5 py-2 text-xs pill-input"
                />
              </div>
            </div>

            {/* 6. Sworn Good-Faith Declaration */}
            <label className="flex items-start gap-3 p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 cursor-pointer">
              <input
                type="checkbox"
                checked={swornDeclaration}
                onChange={(e) => setSwornDeclaration(e.target.checked)}
                className="mt-0.5 accent-[#C26D53]"
              />
              <span className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                <strong>Sworn Good-Faith Declaration:</strong> I declare under penalty of perjury under Philippine law that the information in this notice is accurate, that I have a good-faith belief the disputed listing violates applicable law or rights, and that I am authorized to act on behalf of the rights holder or affected party.
              </span>
            </label>

            <div className="flex items-center justify-between gap-4 pt-2">
              <span className="text-[11px] text-stone-500 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#C26D53]" />
                <span>24-Hour RA 11967 Safe Harbor Review</span>
              </span>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-alabaster px-6 py-2.5 text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{isSubmitting ? "Submitting..." : "Submit Formal Takedown Notice"}</span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

export default function LegalTakedownPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0F0F0E]" />}>
      <TakedownFilingContent />
    </Suspense>
  );
}
