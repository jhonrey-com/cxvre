"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Hash, Lock, Send, Trash2, UserCheck, X } from "lucide-react";
import type {
  AdminCaseRecord,
  AdminChatMessageRecord,
  AdminChatRetention,
  AdminStaffMember,
} from "@/lib/db";

interface TeamCommsDrawerProps {
  open: boolean;
  onClose: () => void;
  staffMembers: AdminStaffMember[];
  currentActorRole: string;
  isOwner: boolean;
  activeCaseThread: AdminCaseRecord | null;
  onClearCaseThread: () => void;
}

const CHANNELS = ["#general-ops", "#verifications", "#it-alerts"] as const;

export function TeamCommsDrawer({
  open,
  onClose,
  staffMembers,
  currentActorRole,
  isOwner,
  activeCaseThread,
  onClearCaseThread,
}: TeamCommsDrawerProps) {
  const [channel, setChannel] = useState<string>("#general-ops");
  const [dmTargetId, setDmTargetId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AdminChatMessageRecord[]>([]);
  const [retention, setRetention] = useState<AdminChatRetention>("24h");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const canManageRetention = isOwner || currentActorRole === "SUPER_ADMIN";

  const loadMessages = useCallback(async () => {
    if (!open) return;
    const params = new URLSearchParams();
    if (activeCaseThread) {
      params.set("caseId", activeCaseThread.id);
    } else if (dmTargetId) {
      params.set("dmWith", dmTargetId);
    } else {
      params.set("channel", channel);
    }

    const res = await fetch(`/api/admin/chat?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        messages: AdminChatMessageRecord[];
        retention: AdminChatRetention;
      };
      setMessages(data.messages || []);
      setRetention(data.retention || "24h");
    }
  }, [open, activeCaseThread, dmTargetId, channel]);

  useEffect(() => {
    void loadMessages();
    if (!open) return;
    const timer = setInterval(() => void loadMessages(), 6000);
    return () => clearInterval(timer);
  }, [loadMessages, open]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/admin/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: activeCaseThread || dmTargetId ? undefined : channel,
          recipientId: !activeCaseThread && dmTargetId ? dmTargetId : undefined,
          caseId: activeCaseThread?.id,
          message: draft.trim(),
        }),
      });
      if (res.ok) {
        setDraft("");
        await loadMessages();
      }
    } finally {
      setSending(false);
    }
  };

  const handleRetentionChange = async (next: AdminChatRetention) => {
    const res = await fetch("/api/admin/chat", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ retention: next }),
    });
    if (res.ok) {
      setRetention(next);
      await loadMessages();
    }
  };

  const handleManualPurge = async () => {
    await fetch("/api/admin/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "PURGE_EXPIRED" }),
    });
    await loadMessages();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]">
      <div className="w-full max-w-md h-full bg-white dark:bg-stone-950 border-l border-stone-200 dark:border-stone-800 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              Internal Ops &amp; Incident Comms
            </h2>
            <p className="text-[11px] text-stone-500">
              Retention policy: <strong>{retention}</strong> auto-purge
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
            aria-label="Close Team Comms Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Channel & DM Switcher */}
        <div className="px-4 py-2.5 border-b border-stone-100 dark:border-stone-900 space-y-2 bg-stone-50/70 dark:bg-stone-900/40">
          {activeCaseThread ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-1.5 text-xs">
              <span className="font-bold text-amber-800 dark:text-amber-200 truncate">
                Thread: {activeCaseThread.id} — {activeCaseThread.subject}
              </span>
              <button
                type="button"
                onClick={onClearCaseThread}
                className="text-[11px] font-bold underline shrink-0"
              >
                Channels
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {CHANNELS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => {
                      setDmTargetId(null);
                      setChannel(ch);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      !dmTargetId && channel === ch
                        ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950"
                        : "bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400"
                    }`}
                  >
                    <Hash className="w-3 h-3" />
                    {ch.slice(1)}
                  </button>
                ))}
              </div>
              {staffMembers.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <span className="text-[10px] font-bold uppercase text-stone-400 shrink-0">
                    DM:
                  </span>
                  {staffMembers.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setDmTargetId(st.id)}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                        dmTargetId === st.id
                          ? "bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300"
                          : "border-stone-200 dark:border-stone-800 text-stone-500"
                      }`}
                    >
                      <UserCheck className="w-3 h-3" /> {st.name}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Retention Controls (Owner / Super Admin) */}
          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-stone-500">
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3 h-3" /> Ephemeral Auto-Wipe
            </span>
            {canManageRetention ? (
              <div className="flex items-center gap-1.5">
                <select
                  value={retention}
                  onChange={(e) =>
                    void handleRetentionChange(e.target.value as AdminChatRetention)
                  }
                  className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-0.5 text-[11px] font-semibold"
                >
                  <option value="24h">24h (Default)</option>
                  <option value="7d">7 Days</option>
                  <option value="30d">30 Days</option>
                  <option value="disabled">Disabled</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleManualPurge()}
                  title="Purge Expired Messages Now"
                  className="rounded-lg p-1 text-stone-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="font-mono">{retention}</span>
            )}
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="py-16 text-center text-xs text-stone-400">
              No messages in this channel within the active retention window.
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-stone-100 dark:border-stone-800/80 bg-stone-50/60 dark:bg-stone-900/60 p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-stone-900 dark:text-stone-100">
                      {m.senderName}
                    </span>
                    <span className="rounded bg-stone-200/70 dark:bg-stone-800 px-1.5 py-0.5 text-[10px] font-mono text-stone-600 dark:text-stone-400">
                      {m.senderRole}
                    </span>
                  </div>
                  <span className="text-[10px] text-stone-400">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="text-xs text-stone-700 dark:text-stone-300 whitespace-pre-wrap">
                  {m.message}
                </p>
                {m.mentions && m.mentions.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {m.mentions.map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 text-[10px] font-bold"
                      >
                        @{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="p-3 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 space-y-2"
        >
          {staffMembers.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <span className="text-[10px] text-stone-400 shrink-0">Mention:</span>
              {staffMembers.slice(0, 5).map((st) => {
                const handle = st.name.toLowerCase().replace(/\s+/g, ".");
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setDraft((prev) => `${prev}${prev ? " " : ""}@${handle} `)}
                    className="shrink-0 rounded bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 px-1.5 py-0.5 text-[10px] text-stone-600 dark:text-stone-300"
                  >
                    @{handle}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write update, @mention staff, or coordinate escalation..."
              className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 p-2.5 hover:opacity-90 disabled:opacity-40"
              aria-label="Send Message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

