"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import {
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Mail,
  MessageSquareHeart,
  Send,
  ImagePlus,
  X,
} from "lucide-react";
import { FEEDBACK_IMAGE_LIMITS, validateImageDataUrl } from "@/lib/security/imageValidation";
import { useAntiBotProtection } from "@/lib/security/clientAntiBot";
import { HumanCheckFallbackCard } from "@/components/HumanCheckFallbackCard";

type FeedbackType =
  | "FEATURE_REQUEST"
  | "CHANGE_RECOMMENDATION"
  | "BUG_REPORT"
  | "GENERAL_APPRECIATION";

const FEEDBACK_CATEGORIES: Array<{ value: FeedbackType; label: string; hint: string }> = [
  {
    value: "FEATURE_REQUEST",
    label: "Feature Request",
    hint: "Suggest a helpful workflow, search filter, or merchant tool.",
  },
  {
    value: "CHANGE_RECOMMENDATION",
    label: "Change Recommendation",
    hint: "Share ideas to make layout, copy, or booking faster and clearer.",
  },
  {
    value: "BUG_REPORT",
    label: "Bug Report",
    hint: "Report broken buttons, display glitches, or reference codes (e.g. CXV-UI-402).",
  },
  {
    value: "GENERAL_APPRECIATION",
    label: "General Appreciation",
    hint: "Tell us what worked well for your neighborhood visit or establishment.",
  },
];

export default function FeedbackPortalPage() {
  const [feedbackType, setFeedbackType] = useState<FeedbackType>("FEATURE_REQUEST");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [affectedPage, setAffectedPage] = useState("");
  const [email, setEmail] = useState("");
  const [attachments, setAttachments] = useState<Array<{ name: string; dataUrl: string }>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const antiBot = useAntiBotProtection("feedback", true);

  const handleAttachImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    const selected = Array.from(e.target.files || []);
    e.target.value = "";
    if (selected.length === 0) return;

    const remaining = 3 - attachments.length;
    if (remaining <= 0) {
      setError("You can attach up to 3 screenshots per submission.");
      return;
    }

    const slice = selected.slice(0, remaining);
    if (selected.length > remaining) {
      setError("Only up to 3 screenshots can be attached. Extra files were skipped.");
    }

    for (const file of slice) {
      if (file.size > FEEDBACK_IMAGE_LIMITS.maxBytes) {
        setError(`${file.name} exceeds the 3MB limit per image.`);
        continue;
      }
      const raw = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      });
      if (!raw) continue;
      const checked = validateImageDataUrl(raw, FEEDBACK_IMAGE_LIMITS);
      if (!checked.valid || !checked.dataUrl) {
        setError(checked.error || `${file.name} is not a valid PNG, JPG, WEBP, or GIF image.`);
        continue;
      }
      setAttachments((prev) =>
        prev.length < 3 ? [...prev, { name: file.name, dataUrl: checked.dataUrl! }] : prev
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const sec = await antiBot.getSubmissionSecurity();
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sec.powHeader ? { "X-CXV-PoW": sec.powHeader } : {}),
        },
        body: JSON.stringify({
          feedbackType,
          subject,
          description,
          affectedPage,
          email,
          attachments: attachments.map((a) => a.dataUrl),
          _hpWebsite: sec.honeypot,
          _fallbackToken: sec.fallbackToken,
          _fallbackAnswer: sec.fallbackAnswer,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        antiBot.handleChallengeResponse(json);
        throw new Error(json.error || "Unable to submit feedback.");
      }
      antiBot.resetChallenge();
      setSubmittedRef(json.feedbackId);
      setSubject("");
      setDescription("");
      setAffectedPage("");
      setAttachments([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error sending feedback.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0F0F0E] text-[#1C1917] dark:text-[#F5F3EF]">
      <Navbar />

      <main className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-12 sm:py-16 space-y-8 flex-1">
        <div className="space-y-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Discovery</span>
          </Link>

          <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-stone-900 dark:text-white">
            Feedback, Ideas &amp; Bug Reports
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            Help shape CXVRE across the Philippines. Every feature request, improvement suggestion, or bug report goes straight to our product and engineering team—with no account required. You can also email product suggestions and recommendations directly to{" "}
            <a
              href="mailto:suggestions@cxvre.com"
              className="font-semibold text-[#C26D53] hover:underline"
            >
              suggestions@cxvre.com
            </a>
            .
          </p>
        </div>

        {submittedRef ? (
          <div className="bento-card-static p-8 rounded-3xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl mx-auto bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-display font-bold text-stone-900 dark:text-white">
              Salamat! We received your feedback.
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
              Reference ID: <code className="font-mono font-bold text-[#C26D53]">{submittedRef}</code>.
              {email
                ? " Thank you for leaving your email—our team may reach out if we have follow-up questions or once your suggestion ships."
                : " Your note has been logged directly for review by our team."}
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSubmittedRef(null);
                }}
                className="px-5 py-2 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold cursor-pointer"
              >
                Send Another Note
              </button>
              <Link
                href="/"
                className="px-5 py-2 rounded-full border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-700 dark:text-stone-300"
              >
                Return Home
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bento-card-static p-6 sm:p-8 rounded-3xl space-y-5">
            {error && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                Feedback Category
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FEEDBACK_CATEGORIES.map((cat) => {
                  const active = feedbackType === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setFeedbackType(cat.value)}
                      className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                        active
                          ? "border-[#C26D53] bg-[#C26D53]/10 text-stone-900 dark:text-white"
                          : "border-stone-200 dark:border-white/10 hover:border-stone-300 text-stone-600 dark:text-stone-400"
                      }`}
                    >
                      <div className="text-xs font-semibold">{cat.label}</div>
                      <div className="text-[11px] opacity-80 mt-0.5 leading-snug">{cat.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="fb-subject" className="font-semibold text-stone-800 dark:text-stone-200">
                Summary / Subject *
              </label>
              <input
                id="fb-subject"
                type="text"
                required
                minLength={3}
                maxLength={140}
                placeholder="e.g. Add late-night filter for study lounges in Cebu"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 pill-input"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="fb-desc" className="font-semibold text-stone-800 dark:text-stone-200">
                Details *
              </label>
              <textarea
                id="fb-desc"
                required
                minLength={10}
                maxLength={3000}
                rows={5}
                placeholder="Share steps to reproduce, reference error code (e.g. CXV-UI-402), or explain how your suggestion helps..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141413] text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C26D53]/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <label htmlFor="fb-page" className="font-semibold text-stone-800 dark:text-stone-200">
                  Page / URL (Optional)
                </label>
                <input
                  id="fb-page"
                  type="text"
                  placeholder="e.g. /store/abaca-banilad"
                  value={affectedPage}
                  onChange={(e) => setAffectedPage(e.target.value)}
                  className="w-full px-3.5 py-2.5 pill-input"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="fb-email" className="font-semibold text-stone-800 dark:text-stone-200">
                  Your Email (Optional)
                </label>
                <input
                  id="fb-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 pill-input"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-stone-800 dark:text-stone-200">
                  Screenshots (Optional — up to 3 images)
                </label>
                <span className="text-[11px] text-stone-500">
                  PNG, JPG, WEBP, GIF · max 3MB each
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {attachments.length < 3 && (
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-stone-200 dark:border-white/15 bg-white dark:bg-[#191816] hover:border-[#C26D53] text-xs font-semibold text-stone-700 dark:text-stone-200 cursor-pointer transition">
                    <ImagePlus className="w-3.5 h-3.5 text-[#C26D53]" />
                    <span>Attach Image ({attachments.length}/3)</span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={handleAttachImages}
                    />
                  </label>
                )}

                {attachments.map((att, idx) => (
                  <div
                    key={`${att.name}-${idx}`}
                    className="relative group rounded-xl border border-stone-200 dark:border-white/15 overflow-hidden bg-white dark:bg-[#191816] p-1 flex items-center gap-2 pr-7"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="w-10 h-10 rounded-lg object-cover"
                    />
                    <span className="text-[11px] text-stone-600 dark:text-stone-300 max-w-[110px] truncate">
                      {att.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                      }
                      aria-label={`Remove ${att.name}`}
                      className="absolute top-1 right-1 p-1 rounded-full bg-stone-200/80 dark:bg-white/15 text-stone-700 dark:text-stone-200 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-stone-100/80 dark:bg-white/[0.03] border border-stone-200/80 dark:border-white/10 flex items-start gap-2.5 text-[11px] text-stone-600 dark:text-stone-400">
              <MessageSquareHeart className="w-4 h-4 text-[#C26D53] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Leaving an email is completely optional, and we genuinely appreciate it—if you choose to share it, we may follow up to clarify details or let you know when your suggestion goes live.
              </p>
            </div>

            <input
              type="text"
              name="websiteUrl"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={antiBot.honeypot}
              onChange={(e) => antiBot.setHoneypot(e.target.value)}
              className="sr-only"
            />

            {antiBot.humanChallenge && (
              <HumanCheckFallbackCard
                challenge={antiBot.humanChallenge}
                answer={antiBot.humanAnswer}
                onAnswerChange={antiBot.setHumanAnswer}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <a
                href="mailto:suggestions@cxvre.com"
                className="px-4 py-2.5 rounded-full border border-stone-200 dark:border-white/15 hover:bg-stone-100 dark:hover:bg-white/[0.06] text-xs font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 transition"
              >
                <Mail className="w-3.5 h-3.5 text-[#C26D53]" />
                <span>suggestions@cxvre.com</span>
              </a>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-full bg-[#C26D53] hover:bg-[#B05B42] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm disabled:opacity-50 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? "Sending..." : "Submit Feedback"}</span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

