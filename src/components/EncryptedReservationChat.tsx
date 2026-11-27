"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Lock, Send, ShieldCheck, X, MessageSquare } from "lucide-react";
import {
  deriveReservationChatKey,
  encryptChatMessage,
  decryptChatMessage,
  type ChatCryptoKey,
} from "@/lib/crypto/e2ee";

interface EncryptedReservationChatProps {
  reservationCode: string;
  storeId: string;
  storeName: string;
  senderRole: "CUSTOMER" | "MERCHANT";
  onClose?: () => void;
}

interface DecryptedChatMessage {
  id: string;
  senderRole: "CUSTOMER" | "MERCHANT";
  text: string;
  createdAt: number;
}

export function EncryptedReservationChat({
  reservationCode,
  storeId,
  storeName,
  senderRole,
  onClose,
}: EncryptedReservationChatProps) {
  const normalizedCode = reservationCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const consentStorageKey = `cxvre_chat_storage_consent_${normalizedCode}`;

  const [hasConsent, setHasConsent] = useState<boolean>(() => {
    if (senderRole === "MERCHANT") return true;
    if (typeof window === "undefined") return false;
    return localStorage.getItem(consentStorageKey) === "accepted";
  });

  const [chatKey, setChatKey] = useState<ChatCryptoKey | null>(null);
  const [messages, setMessages] = useState<DecryptedChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Derive HKDF-SHA256 AES-GCM key once consent is granted
  useEffect(() => {
    if (!hasConsent || !normalizedCode) return;
    let active = true;
    deriveReservationChatKey(normalizedCode)
      .then((key) => {
        if (active) setChatKey(key);
      })
      .catch(() => {
        if (active) setError("Could not initialize local encryption key.");
      });
    return () => {
      active = false;
    };
  }, [hasConsent, normalizedCode]);

  const fetchAndDecryptMessages = useCallback(async () => {
    if (!chatKey || !normalizedCode) return;
    try {
      const res = await fetch(
        `/api/chat/messages?code=${encodeURIComponent(normalizedCode)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.success || !Array.isArray(data.messages)) return;

      const decryptedList: DecryptedChatMessage[] = [];
      for (const m of data.messages as Array<{
        id: string;
        senderRole: "CUSTOMER" | "MERCHANT";
        ciphertext: string;
        iv: string;
        createdAt: number;
      }>) {
        try {
          const text = await decryptChatMessage(chatKey, m.ciphertext, m.iv);
          decryptedList.push({
            id: m.id,
            senderRole: m.senderRole,
            text,
            createdAt: m.createdAt,
          });
        } catch {
          decryptedList.push({
            id: m.id,
            senderRole: m.senderRole,
            text: "[Encrypted message — unable to decrypt]",
            createdAt: m.createdAt,
          });
        }
      }
      setMessages(decryptedList);
    } catch {
      // ignore transient network errors
    }
  }, [chatKey, normalizedCode]);

  useEffect(() => {
    if (!chatKey) return;
    fetchAndDecryptMessages();
    const interval = setInterval(fetchAndDecryptMessages, 3000);
    return () => clearInterval(interval);
  }, [chatKey, fetchAndDecryptMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleAcceptConsent = () => {
    if (typeof window !== "undefined") {
      localStorage.setItem(consentStorageKey, "accepted");
    }
    setHasConsent(true);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !chatKey || isSending) return;

    const text = draft.trim();
    setIsSending(true);
    setError("");
    try {
      const { ciphertext, iv } = await encryptChatMessage(chatKey, text);
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationCode: normalizedCode,
          storeId,
          senderRole,
          ciphertext,
          iv,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed sending encrypted message");
      }
      setDraft("");
      await fetchAndDecryptMessages();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed sending message");
    } finally {
      setIsSending(false);
    }
  };

  // Customer Consent Gate (Pre-Chat Disclosure)
  if (!hasConsent) {
    return (
      <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141413] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-stone-900 dark:text-white font-display font-semibold text-sm">
            <ShieldCheck className="w-4 h-4 text-[#5B8266] shrink-0" />
            <span>Privacy &amp; Local Device Storage Notice</span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-white cursor-pointer"
              aria-label="Close notice"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
          Secure chat with <strong>{storeName}</strong> uses temporary local browser storage on your device to hold your session decryption key so CXVRE cannot read your messages. Messages are encrypted in your browser before transmission and automatically purged once your reservation is completed.
        </p>

        <div className="flex items-center justify-end gap-2 pt-1">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-xs font-semibold btn-stone cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={handleAcceptConsent}
            className="px-4 py-2 rounded-full text-xs font-semibold bg-[#5B8266] hover:bg-[#4c6e55] text-white transition cursor-pointer"
          >
            I Understand, Start Secure Chat
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141413] flex flex-col overflow-hidden">
      {/* Chat Header */}
      <div className="px-4 py-3 border-b border-stone-200 dark:border-white/10 flex items-center justify-between gap-2 bg-stone-50/70 dark:bg-white/[0.02]">
        <div className="flex items-center gap-2 min-w-0">
          <Lock className="w-3.5 h-3.5 text-[#5B8266] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
              End-to-End Encrypted Chat • {storeName}
            </p>
            <p className="text-[10px] text-stone-500 dark:text-stone-400">
              Auto-purged when reservation completes
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-white cursor-pointer"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Messages Feed */}
      <div className="p-4 space-y-2.5 max-h-60 overflow-y-auto enterprise-scroll bg-[#FAF8F5]/60 dark:bg-[#0F0F0E]/60">
        {messages.length === 0 ? (
          <div className="py-6 text-center space-y-1.5 text-stone-400">
            <MessageSquare className="w-5 h-5 mx-auto opacity-60" />
            <p className="text-xs">
              No messages yet. Coordinate arrival time or special requests privately.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const isOwn = m.senderRole === senderRole;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isOwn ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed ${
                    isOwn
                      ? "bg-[#1C1917] text-[#FAF8F5] dark:bg-[#F5F3EF] dark:text-[#0F0F0E] rounded-br-sm"
                      : "bg-white dark:bg-[#1E1D1B] text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-white/10 rounded-bl-sm"
                  }`}
                >
                  {m.text}
                </div>
                <span className="text-[10px] text-stone-400 mt-0.5 px-1">
                  {m.senderRole === "MERCHANT" ? "Store" : "Guest"} •{" "}
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="px-4 py-1.5 bg-rose-50 dark:bg-rose-950/30 text-[11px] text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="p-3 border-t border-stone-200 dark:border-white/10 flex items-center gap-2 bg-white dark:bg-[#141413]"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write an encrypted message..."
          maxLength={1000}
          className="flex-1 px-3.5 py-2 text-xs pill-input"
        />
        <button
          type="submit"
          disabled={isSending || !draft.trim() || !chatKey}
          className="p-2 rounded-full bg-[#C26D53] hover:bg-[#B05B42] text-white disabled:opacity-40 transition cursor-pointer shrink-0"
          aria-label="Send encrypted message"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}

