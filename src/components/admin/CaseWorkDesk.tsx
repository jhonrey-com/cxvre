"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Inbox,
  MessageSquare,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import type {
  AdminCaseDepartment,
  AdminCaseQueueType,
  AdminCaseRecord,
  AdminCaseStatus,
  PlatformFeedbackRecord,
  StaffShiftRecord,
} from "@/lib/db";

interface CaseWorkDeskProps {
  onOpenCaseThread: (caseRecord: AdminCaseRecord) => void;
  refreshSignal?: number;
}

const QUEUE_LABELS: { id: "ALL" | AdminCaseQueueType; label: string }[] = [
  { id: "ALL", label: "All Queues" },
  { id: "STORE_VERIFICATION", label: "Store Verification" },
  { id: "CHANGE_OWNERSHIP", label: "Ownership Claims" },
  { id: "FEEDBACK_BUG", label: "Feedback & Bugs" },
  { id: "IT_ERROR", label: "IT Escalations" },
];

const NEXT_DEPT: Record<AdminCaseDepartment, AdminCaseDepartment> = {
  MODERATION: "IT_SUPPORT",
  IT_SUPPORT: "EXECUTIVE",
  EXECUTIVE: "EXECUTIVE",
};

export function CaseWorkDesk({ onOpenCaseThread, refreshSignal = 0 }: CaseWorkDeskProps) {
  const [subTab, setSubTab] = useState<"CASES" | "FEEDBACK" | "SHIFTS">("CASES");
  const [queueFilter, setQueueFilter] = useState<"ALL" | AdminCaseQueueType>("ALL");
  const [cases, setCases] = useState<AdminCaseRecord[]>([]);
  const [feedback, setFeedback] = useState<PlatformFeedbackRecord[]>([]);
  const [shifts, setShifts] = useState<StaffShiftRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [newSubject, setNewSubject] = useState("");
  const [newSummary, setNewSummary] = useState("");
  const [newQueue, setNewQueue] = useState<AdminCaseQueueType>("STORE_VERIFICATION");
  const [newPriority, setNewPriority] = useState<"NORMAL" | "HIGH" | "URGENT">("NORMAL");
  const [showCreate, setShowCreate] = useState(false);

  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState("");
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, fRes, sRes] = await Promise.all([
        fetch("/api/admin/cases?limit=120", { cache: "no-store" }),
        fetch("/api/admin/feedback", { cache: "no-store" }),
        fetch("/api/admin/shifts", { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const cData = (await cRes.json()) as { cases?: AdminCaseRecord[] };
        setCases(cData.cases || []);
      }
      if (fRes.ok) {
        const fData = (await fRes.json()) as { feedback?: PlatformFeedbackRecord[] };
        setFeedback(fData.feedback || []);
      }
      if (sRes.ok) {
        const sData = (await sRes.json()) as { shifts?: StaffShiftRecord[] };
        setShifts(sData.shifts || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll, refreshSignal]);

  const filteredCases = useMemo(() => {
    if (queueFilter === "ALL") return cases;
    return cases.filter((c) => c.queueType === queueFilter);
  }, [cases, queueFilter]);

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newSummary.trim()) return;
    const res = await fetch("/api/admin/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        queueType: newQueue,
        subject: newSubject.trim(),
        summary: newSummary.trim(),
        priority: newPriority,
      }),
    });
    if (res.ok) {
      setNewSubject("");
      setNewSummary("");
      setShowCreate(false);
      await fetchAll();
    }
  };

  const handlePatchCase = async (
    id: string,
    patch: {
      status?: AdminCaseStatus;
      department?: AdminCaseDepartment;
      resolutionNotes?: string;
    }
  ) => {
    const res = await fetch("/api/admin/cases", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      setEditingNotesId(null);
      await fetchAll();
    }
  };

  const handleFeedbackAction = async (
    id: string,
    status: "OPEN" | "TRIAGED" | "RESOLVED",
    createCase: boolean
  ) => {
    const res = await fetch("/api/admin/feedback", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, createCase }),
    });
    if (res.ok) {
      await fetchAll();
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("CASES")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
              subTab === "CASES"
                ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 border-transparent"
                : "bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300"
            }`}
          >
            <Inbox className="w-3.5 h-3.5" /> Work Queues ({cases.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("FEEDBACK")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
              subTab === "FEEDBACK"
                ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 border-transparent"
                : "bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Public Feedback ({feedback.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("SHIFTS")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
              subTab === "SHIFTS"
                ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 border-transparent"
                : "bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300"
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Staff Shift Logs ({shifts.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {subTab === "CASES" && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white px-3.5 py-2 text-xs font-bold transition"
            >
              <Plus className="w-3.5 h-3.5" /> New Case
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Sync
          </button>
        </div>
      </div>

      {subTab === "CASES" && (
        <div className="space-y-4">
          {/* Queue Filter Strip */}
          <div className="flex flex-wrap gap-2">
            {QUEUE_LABELS.map((q) => {
              const count =
                q.id === "ALL"
                  ? cases.length
                  : cases.filter((c) => c.queueType === q.id).length;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQueueFilter(q.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                    queueFilter === q.id
                      ? "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300"
                      : "bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-500"
                  }`}
                >
                  {q.label} ({count})
                </button>
              );
            })}
          </div>

          {showCreate && (
            <form
              onSubmit={handleCreateCase}
              className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 shadow-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={newQueue}
                  onChange={(e) => setNewQueue(e.target.value as AdminCaseQueueType)}
                  className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs"
                >
                  <option value="STORE_VERIFICATION">Store Verification</option>
                  <option value="CHANGE_OWNERSHIP">Change Ownership</option>
                  <option value="FEEDBACK_BUG">Feedback / Bug</option>
                  <option value="IT_ERROR">IT Error Escalation</option>
                </select>
                <select
                  value={newPriority}
                  onChange={(e) =>
                    setNewPriority(e.target.value as "NORMAL" | "HIGH" | "URGENT")
                  }
                  className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs"
                >
                  <option value="NORMAL">Priority: NORMAL</option>
                  <option value="HIGH">Priority: HIGH</option>
                  <option value="URGENT">Priority: URGENT</option>
                </select>
                <input
                  type="text"
                  placeholder="Case Subject"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs"
                  required
                />
              </div>
              <textarea
                rows={2}
                placeholder="Structured case summary & investigation context..."
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-3 py-1.5 text-xs text-stone-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 px-4 py-1.5 text-xs font-bold"
                >
                  Open Case
                </button>
              </div>
            </form>
          )}

          {filteredCases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-800 p-10 text-center text-xs text-stone-500">
              No cases matching this queue filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCases.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="font-bold text-stone-500">{c.id}</span>
                        <span className="rounded-md bg-stone-100 dark:bg-stone-800 px-2 py-0.5 font-sans font-bold text-stone-700 dark:text-stone-300">
                          {c.queueType}
                        </span>
                        <span className="rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-300 px-2 py-0.5 font-sans font-bold">
                          DEPT: {c.department}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-sans font-bold ${
                            c.priority === "URGENT"
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : c.priority === "HIGH"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400"
                          }`}
                        >
                          {c.priority}
                        </span>
                        {c.errorCode && (
                          <span className="rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 px-2 py-0.5 font-bold">
                            {c.errorCode}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                        {c.subject}
                      </h3>
                      <p className="text-xs text-stone-600 dark:text-stone-400">{c.summary}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={c.status}
                        onChange={(e) =>
                          void handlePatchCase(c.id, {
                            status: e.target.value as AdminCaseStatus,
                          })
                        }
                        className="rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs font-bold"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="IN_PROGRESS">IN_PROGRESS</option>
                        <option value="ESCALATED">ESCALATED</option>
                        <option value="RESOLVED">RESOLVED</option>
                      </select>

                      {c.department !== "EXECUTIVE" && (
                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchCase(c.id, {
                              status: "ESCALATED",
                              department: NEXT_DEPT[c.department],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Escalate to {NEXT_DEPT[c.department]}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenCaseThread(c)}
                        className="inline-flex items-center gap-1 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-2.5 py-1.5 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Thread
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                    <span>
                      Opened by <strong>{c.createdBy}</strong> •{" "}
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                    {editingNotesId === c.id ? (
                      <div className="flex items-center gap-2 w-full mt-2">
                        <input
                          type="text"
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          placeholder="Resolution notes..."
                          className="flex-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchCase(c.id, { resolutionNotes: draftNotes })
                          }
                          className="rounded-lg bg-emerald-600 text-white px-3 py-1 text-xs font-bold"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNotesId(c.id);
                          setDraftNotes(c.resolutionNotes || "");
                        }}
                        className="text-amber-600 dark:text-amber-400 font-semibold hover:underline"
                      >
                        {c.resolutionNotes
                          ? `Notes: ${c.resolutionNotes}`
                          : "+ Add Resolution Notes"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === "FEEDBACK" && (
        <div className="space-y-3">
          {feedback.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-800 p-10 text-center text-xs text-stone-500">
              No public feedback submissions yet.
            </div>
          ) : (
            feedback.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex flex-wrap items-start justify-between gap-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="rounded-md bg-stone-100 dark:bg-stone-800 px-2 py-0.5 font-bold">
                      {item.feedbackType}
                    </span>
                    <span className="font-mono text-stone-500">{item.status}</span>
                    {item.affectedPage && (
                      <span className="font-mono text-stone-400">{item.affectedPage}</span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {item.subject}
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400">{item.description}</p>
                  {item.attachments && item.attachments.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {item.attachments.map((imgSrc, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPreviewAttachment(imgSrc)}
                          className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 hover:border-[#C26D53] transition cursor-pointer bg-stone-50 dark:bg-black/40"
                          title={`Open screenshot ${idx + 1}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={imgSrc}
                            alt={`Feedback screenshot ${idx + 1}`}
                            className="w-20 h-14 object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleFeedbackAction(item.id, "TRIAGED", true)}
                    className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300"
                  >
                    Escalate to Case
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFeedbackAction(item.id, "RESOLVED", false)}
                    className="rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold"
                  >
                    Mark Resolved
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "SHIFTS" && (
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 text-[11px] uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3">Operator</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Time In</th>
                <th className="px-4 py-3">Time Out</th>
                <th className="px-4 py-3">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
              {shifts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                    No staff shifts recorded yet. Use Time In in the top bar to begin logging attendance.
                  </td>
                </tr>
              ) : (
                shifts.map((s) => {
                  const endMs = s.clockOutAt ?? Date.now();
                  const mins = Math.max(0, Math.round((endMs - s.clockInAt) / 60000));
                  return (
                    <tr key={s.id}>
                      <td className="px-4 py-3 font-semibold text-stone-900 dark:text-stone-100">
                        {s.actorName}
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-500">{s.actorRole}</td>
                      <td className="px-4 py-3">{new Date(s.clockInAt).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        {s.clockOutAt ? (
                          new Date(s.clockOutAt).toLocaleString()
                        ) : (
                          <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 font-bold text-[10px]">
                            ON DUTY
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {Math.floor(mins / 60)}h {mins % 60}m
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {previewAttachment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="relative max-w-3xl w-full rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewAttachment(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white cursor-pointer"
              aria-label="Close screenshot preview"
            >
              <X className="w-4 h-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewAttachment}
              alt="Feedback attachment preview"
              className="w-full max-h-[80vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}

