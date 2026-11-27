"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Search,
  Lock,
  LogOut,
  RefreshCw,
  ArrowUpRight,
  UserCheck,
  FileText,
  Activity,
  Users,
  BarChart3,
  Mail,
  Send,
  Loader2,
  Trash2,
  ToggleLeft,
  ToggleRight,
  GitPullRequest,
  Check,
  X,
  Tag,
  ArrowRightLeft,
  Menu,
  ChevronRight,
  Eye,
  Building2,
  Phone,
  Globe,
  Megaphone,
  Download,
  Pin,
  RotateCcw,
  Inbox,
  MessageSquare,
  Clock,
  KeyRound,
} from "lucide-react";
import { StoreListing } from "@/lib/schemas/store";
import { createHmacSha256Signature } from "@/lib/crypto/e2ee";
import { SectionErrorBoundary } from "@/components/ErrorBoundary";
import { CaseWorkDesk } from "@/components/admin/CaseWorkDesk";
import { TotpSecurityPanel } from "@/components/admin/TotpSecurityPanel";
import { TeamCommsDrawer } from "@/components/admin/TeamCommsDrawer";
import type {
  AdminCaseRecord,
  AdminMenuVisibilityMode,
  AdminRole,
  AdminStaffMember,
  AdminStaffPermissions,
  StaffShiftRecord,
} from "@/lib/db";

export interface StoreReport {
  id: string;
  storeId: string;
  storeName?: string;
  reporterName?: string;
  reporterContact?: string;
  reporterEmail?: string;
  reason: string;
  details?: string;
  status: "PENDING" | "RESOLVED" | "DISMISSED";
  createdAt: number;
}

interface AuditLogRow {
  id: string;
  action: string;
  target_id?: string;
  targetId?: string;
  actor_ip?: string;
  actorIp?: string;
  details?: string;
  created_at?: number | string;
  createdAt?: number | string;
}

interface StoreChangeReview {
  id: string;
  storeId: string;
  storeName: string;
  changedFields: Record<string, { old: unknown; new: unknown }>;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy?: string;
  createdAt: number;
  reviewedAt?: number;
}

interface OwnershipClaimItem {
  id: string;
  storeId: string;
  storeName: string;
  claimantMerchantId: string;
  claimantEmail: string;
  proofNotes: string;
  domainVerified?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy?: string;
  reviewReason?: string;
  createdAt: number;
  reviewedAt?: number;
}

interface TelemetryStats {
  totalStores: number;
  verifiedStores: number;
  pendingStores: number;
  deactivatedStores: number;
  relayedAppointments: number;
  generatedInvites: number;
  totalAudits: number;
}

interface SupportMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  category: "MERCHANT_INQUIRY" | "TAKEDOWN" | "BUG_REPORT" | "GENERAL";
  status: "UNREAD" | "READ" | "REPLIED" | "ARCHIVED";
  replyText?: string;
  createdAt: number;
  repliedAt?: number;
}

interface CustomCategoryItem {
  id: string;
  categoryName?: string;
  category_name?: string;
  submittedByStoreId?: string;
  submitted_by_store_id?: string;
  submittedByStoreName?: string;
  submitted_by_store_name?: string;
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  reviewedBy?: string;
  createdAt?: number;
  created_at?: number;
}

type AdminTab =
  | "WORK_QUEUES"
  | "PENDING_REVIEW"
  | "CHANGE_REVIEWS"
  | "OWNERSHIP_CLAIMS"
  | "CATEGORIES"
  | "REPORTED"
  | "VERIFIED"
  | "DEACTIVATED"
  | "TELEMETRY"
  | "SUPPORT"
  | "ANNOUNCEMENTS"
  | "AUDIT"
  | "STAFF"
  | "ADS_SPOTLIGHTS"
  | "POLICIES"
  | "SECURITY_2FA";

interface AdminActorState {
  actorId: string;
  actorName: string;
  actorRole: AdminRole;
  isOwner: boolean;
  permissions: AdminStaffPermissions;
  menuVisibilityMode: AdminMenuVisibilityMode;
}

const TAB_PERM_MAP: Record<AdminTab, string> = {
  WORK_QUEUES: "work_queues",
  PENDING_REVIEW: "pending",
  CHANGE_REVIEWS: "changes",
  OWNERSHIP_CLAIMS: "ownership",
  CATEGORIES: "categories",
  REPORTED: "reports",
  VERIFIED: "stores",
  DEACTIVATED: "stores",
  TELEMETRY: "audit",
  SUPPORT: "messages",
  ANNOUNCEMENTS: "announcements",
  AUDIT: "audit",
  STAFF: "staff",
  ADS_SPOTLIGHTS: "ads",
  POLICIES: "policies",
  SECURITY_2FA: "security",
};

const ALL_PERMISSION_TABS: Array<{ key: string; label: string }> = [
  { key: "work_queues", label: "Work Queues" },
  { key: "pending", label: "Pending" },
  { key: "changes", label: "Changes" },
  { key: "ownership", label: "Ownership" },
  { key: "categories", label: "Categories" },
  { key: "reports", label: "Reports" },
  { key: "stores", label: "Directory" },
  { key: "messages", label: "Support" },
  { key: "announcements", label: "Notices" },
  { key: "audit", label: "Audit & Stats" },
  { key: "ads", label: "Ads" },
  { key: "policies", label: "Policies" },
  { key: "staff", label: "Staff RBAC" },
];

interface AdminConsoleProps {
  initialClientIp: string;
  failoverUsed: string | null;
  initialIsUnlocked?: boolean;
}

export function AdminConsole({
  initialClientIp,
  failoverUsed,
  initialIsUnlocked = false,
}: AdminConsoleProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("PENDING_REVIEW");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [stores, setStores] = useState<StoreListing[]>([]);
  const [reports, setReports] = useState<StoreReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [changeReviews, setChangeReviews] = useState<StoreChangeReview[]>([]);
  const [ownershipClaims, setOwnershipClaims] = useState<OwnershipClaimItem[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategoryItem[]>([]);
  const [staffList, setStaffList] = useState<AdminStaffMember[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryStats | null>(null);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);

  // Ads & Spotlights Governance State
  const [adGovernance, setAdGovernance] = useState<{
    adsEnabled: boolean;
    defaultCityCap: number;
    cityCaps: Record<string, number>;
  }>({ adsEnabled: false, defaultCityCap: 3, cityCaps: {} });
  const [earlyAccessMerchants, setEarlyAccessMerchants] = useState<
    Array<{
      id: string;
      name: string;
      category: string;
      city: string;
      province: string;
      verificationStatus: string;
      updatedAt: number;
    }>
  >([]);
  const [newCityCapName, setNewCityCapName] = useState("");
  const [newCityCapLimit, setNewCityCapLimit] = useState("3");
  const [isSavingAds, setIsSavingAds] = useState(false);

  // Policies & Legal CMS State
  const [policySlug, setPolicySlug] = useState<"privacy" | "terms" | "cookies" | "safety">("privacy");
  const [policyTitle, setPolicyTitle] = useState("Privacy Policy");
  const [policyEffectiveDate, setPolicyEffectiveDate] = useState("November 2026");
  const [policySections, setPolicySections] = useState<Array<{ id: string; title: string; body: string }>>([
    {
      id: "scope-and-role",
      title: "Scope & Platform Directory Role",
      body: "CXVRE (cxvre.com) operates as a private local discovery directory and direct reservation relay.",
    },
  ]);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);
  const [policySaveMessage, setPolicySaveMessage] = useState("");

  // Right-Side Split-Pane Record Inspector Drawer State
  const [inspectedStoreId, setInspectedStoreId] = useState<string | null>(null);
  const [inspectorReason, setInspectorReason] = useState<string>("");

  // Action Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    storeId: string;
    storeName: string;
    action: "APPROVE" | "DEACTIVATE" | "REVERT_PENDING";
  } | null>(null);
  const [confirmReason, setConfirmReason] = useState("");

  const [clientIp, setClientIp] = useState<string>(initialClientIp);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingStoreId, setLoadingStoreId] = useState<string | null>(null);
  const [adminSearch, setAdminSearch] = useState<string>("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Hardened Admin Session State
  const [isUnlocked, setIsUnlocked] = useState<boolean>(initialIsUnlocked);
  const [masterSecretInput, setMasterSecretInput] = useState<string>("");
  const [requiresTotp, setRequiresTotp] = useState<boolean>(false);
  const [totpCodeInput, setTotpCodeInput] = useState<string>("");
  const [backupCodeInput, setBackupCodeInput] = useState<string>("");
  const [csrfToken, setCsrfToken] = useState<string>("");
  const [unlockError, setUnlockError] = useState<string>("");
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);

  // RBAC, Shift Clock & Internal Comms Drawer State
  const [actorContext, setActorContext] = useState<AdminActorState>({
    actorId: "owner",
    actorName: "Platform Owner",
    actorRole: "SUPER_ADMIN",
    isOwner: true,
    permissions: {
      tabs: ALL_PERMISSION_TABS.map((t) => t.key).concat(["security"]),
      canEscalateIt: true,
      canManageCases: true,
    },
    menuVisibilityMode: "GRAY_OUT",
  });
  const [activeShift, setActiveShift] = useState<StaffShiftRecord | null>(null);
  const [isClockingShift, setIsClockingShift] = useState<boolean>(false);
  const [commsOpen, setCommsOpen] = useState<boolean>(false);
  const [activeCaseThread, setActiveCaseThread] = useState<AdminCaseRecord | null>(null);
  const [casesRefreshSignal, setCasesRefreshSignal] = useState<number>(0);

  const [ipAuthorizedStatus, setIpAuthorizedStatus] = useState<string>("");
  const [actionMessage, setActionMessage] = useState<string>("");

  // Staff creation form
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffRole, setNewStaffRole] = useState<AdminRole>("MODERATOR");
  const [newStaffVisibilityMode, setNewStaffVisibilityMode] =
    useState<AdminMenuVisibilityMode>("GRAY_OUT");
  const [createdStaffKey, setCreatedStaffKey] = useState<string | null>(null);

  // Support reply form
  const [selectedMessage, setSelectedMessage] = useState<SupportMessage | null>(null);
  const [replyInput, setReplyInput] = useState("");
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  // Merchant Notice Composer State
  const [announcements, setAnnouncements] = useState<
    Array<{
      id: string;
      title: string;
      content: string;
      category: string;
      isActive: boolean;
      createdAt: number;
    }>
  >([]);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const [noticeCategory, setNoticeCategory] = useState<
    "UPDATE" | "MAINTENANCE" | "FEATURE" | "SECURITY" | "COMPLIANCE"
  >("UPDATE");
  const [isPublishingNotice, setIsPublishingNotice] = useState(false);

  // IP Allowlist & City Search Telemetry State
  const [allowlistedIps, setAllowlistedIps] = useState<
    Array<{ ip: string; label: string | null; addedAt: number }>
  >([]);
  const [newAllowIp, setNewAllowIp] = useState("");
  const [newAllowLabel, setNewAllowLabel] = useState("");
  const [citySearchStats, setCitySearchStats] = useState<
    Array<{ cityName: string; searchCount: number; isPinned: boolean; updatedAt: number }>
  >([]);

  // Audit Log Action Filter
  const [auditActionFilter, setAuditActionFilter] = useState<string>("ALL");

  // Cmd/Ctrl + K Omni-Search Shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const formatTimestamp = (dateVal?: string | number | null): string => {
    if (!dateVal) return "Just now";
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return "Recently";
      return d.toLocaleString("en-PH", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Recently";
    }
  };

  const fetchAdminData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/stores");
      if (res.ok) {
        const data = await res.json();
        setStores(data.stores || []);
        setReports(data.reports || []);
        setAuditLogs(data.auditLogs || []);
        if (data.allowlistedIps) setAllowlistedIps(data.allowlistedIps);
        if (data.clientIp) setClientIp(data.clientIp);
        setIsUnlocked(true);
      }
    } catch (err) {
      console.error("Failed to load admin data:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchChangeReviews = async () => {
    try {
      const res = await fetch("/api/admin/change-reviews");
      if (res.ok) {
        const data = await res.json();
        setChangeReviews(data.reviews || []);
      }
    } catch (err) {
      console.error("Failed to load change reviews:", err);
    }
  };

  const fetchOwnershipClaims = async () => {
    try {
      const res = await fetch("/api/admin/ownership-claims");
      if (res.ok) {
        const data = await res.json();
        setOwnershipClaims(data.claims || []);
      }
    } catch (err) {
      console.error("Failed to load ownership claims:", err);
    }
  };

  const fetchStaff = async () => {
    try {
      const res = await fetch("/api/admin/staff");
      if (res.ok) {
        const data = await res.json();
        setStaffList(data.staff || []);
      }
    } catch (err) {
      console.error("Failed to load staff list:", err);
    }
  };

  const fetchTelemetry = async () => {
    try {
      const res = await fetch("/api/admin/telemetry");
      if (res.ok) {
        const data = await res.json();
        setTelemetry(data.stats || null);
        if (data.cityStats) setCitySearchStats(data.cityStats);
      }
    } catch (err) {
      console.error("Failed to load telemetry:", err);
    }
  };

  const fetchAnnouncements = async () => {
    try {
      const res = await fetch("/api/merchant/announcements");
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data.announcements || []);
      }
    } catch (err) {
      console.error("Failed to load announcements:", err);
    }
  };

  const fetchAllowlistedIps = async () => {
    try {
      const res = await fetch("/api/admin/allowlist-ip");
      if (res.ok) {
        const data = await res.json();
        setAllowlistedIps(data.ips || []);
      }
    } catch (err) {
      console.error("Failed to load allowlisted IPs:", err);
    }
  };

  const fetchCustomCategories = async () => {
    try {
      const res = await fetch("/api/admin/categories");
      if (res.ok) {
        const data = await res.json();
        setCustomCategories(data.categories || []);
      }
    } catch (err) {
      console.error("Failed to load custom categories:", err);
    }
  };

  const fetchSupport = async () => {
    try {
      const res = await fetch("/api/admin/support");
      if (res.ok) {
        const data = await res.json();
        setSupportMessages(data.messages || []);
        if (data.messages?.length > 0 && !selectedMessage) {
          setSelectedMessage(data.messages[0]);
        }
      }
    } catch (err) {
      console.error("Failed to load support messages:", err);
    }
  };

  const fetchAdGovernance = async () => {
    try {
      const res = await fetch("/api/admin/ads");
      if (res.ok) {
        const data = await res.json();
        if (data.governance) setAdGovernance(data.governance);
        setEarlyAccessMerchants(data.earlyAccessMerchants || []);
      }
    } catch (err) {
      console.error("Failed to load ad governance:", err);
    }
  };

  const handleSaveAdGovernance = async (next: {
    adsEnabled?: boolean;
    defaultCityCap?: number;
    cityCaps?: Record<string, number>;
  }) => {
    setIsSavingAds(true);
    try {
      const res = await fetch("/api/admin/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.governance) setAdGovernance(data.governance);
      }
    } catch (err) {
      console.error("Failed updating ad governance:", err);
    } finally {
      setIsSavingAds(false);
    }
  };

  const fetchPolicyForCms = async (slug: "privacy" | "terms" | "cookies" | "safety") => {
    const defaultTitles: Record<string, string> = {
      privacy: "Privacy Policy",
      terms: "Terms of Use",
      cookies: "Cookie & Local Storage Policy",
      safety: "Platform Safety & Takedown Guidelines",
    };
    try {
      const res = await fetch(`/api/policies?slug=${encodeURIComponent(slug)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.policy) {
          setPolicyTitle(data.policy.title);
          setPolicyEffectiveDate(data.policy.effectiveDate);
          setPolicySections(data.policy.sections || []);
          return;
        }
      }
    } catch {
      // fallback to defaults
    }
    setPolicyTitle(defaultTitles[slug] || "Policy Document");
    setPolicyEffectiveDate("November 2026");
    setPolicySections([
      {
        id: "overview",
        title: "Overview & Scope",
        body: `Official ${defaultTitles[slug]} governing cxvre.com.`,
      },
    ]);
  };

  const handlePublishPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPolicy(true);
    setPolicySaveMessage("");
    try {
      const res = await fetch("/api/policies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: policySlug,
          title: policyTitle.trim(),
          effectiveDate: policyEffectiveDate.trim(),
          sections: policySections.filter((s) => s.title.trim() && s.body.trim()),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPolicySaveMessage(`Published ${policyTitle} (Effective: ${policyEffectiveDate}).`);
      } else {
        setPolicySaveMessage(data.error || "Failed publishing policy.");
      }
    } catch {
      setPolicySaveMessage("Network error publishing policy.");
    } finally {
      setIsSavingPolicy(false);
    }
  };

  const fetchActorAndShift = async () => {
    try {
      const [authRes, shiftRes] = await Promise.all([
        fetch("/api/admin/login", { cache: "no-store" }),
        fetch("/api/admin/shifts", { cache: "no-store" }),
      ]);
      if (authRes.ok) {
        const authData = (await authRes.json()) as {
          authenticated?: boolean;
          actor?: AdminActorState;
        };
        if (authData.actor) {
          setActorContext(authData.actor);
        }
      }
      if (shiftRes.ok) {
        const shiftData = (await shiftRes.json()) as {
          activeShift?: StaffShiftRecord | null;
        };
        setActiveShift(shiftData.activeShift || null);
      }
    } catch {
      // ignore if session not yet active
    }
  };

  const refreshAllQueues = async () => {
    await Promise.all([
      fetchAdminData(),
      fetchChangeReviews(),
      fetchOwnershipClaims(),
      fetchCustomCategories(),
      fetchTelemetry(),
      fetchSupport(),
      fetchStaff(),
      fetchAdGovernance(),
      fetchAnnouncements(),
      fetchAllowlistedIps(),
      fetchActorAndShift(),
    ]);
  };

  useEffect(() => {
    refreshAllQueues();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isUnlocked) return;
    if (activeTab === "CHANGE_REVIEWS") fetchChangeReviews();
    if (activeTab === "OWNERSHIP_CLAIMS") fetchOwnershipClaims();
    if (activeTab === "CATEGORIES") fetchCustomCategories();
    if (activeTab === "STAFF") {
      fetchStaff();
      fetchAllowlistedIps();
    }
    if (activeTab === "TELEMETRY") fetchTelemetry();
    if (activeTab === "SUPPORT") fetchSupport();
    if (activeTab === "ANNOUNCEMENTS") fetchAnnouncements();
    if (activeTab === "ADS_SPOTLIGHTS") fetchAdGovernance();
    if (activeTab === "POLICIES") fetchPolicyForCms(policySlug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isUnlocked]);

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeContent.trim()) return;
    setIsPublishingNotice(true);
    try {
      const res = await fetch("/api/merchant/announcements", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({
          title: noticeTitle.trim(),
          content: noticeContent.trim(),
          category: noticeCategory,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNoticeTitle("");
        setNoticeContent("");
        setActionMessage("Merchant platform notice published to System Inbox.");
        await fetchAnnouncements();
        await fetchAdminData();
      } else {
        alert(data.error || "Failed publishing notice.");
      }
    } catch {
      alert("Network error publishing notice.");
    } finally {
      setIsPublishingNotice(false);
    }
  };

  const handleArchiveNotice = async (id: string) => {
    try {
      const res = await fetch(`/api/merchant/announcements?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "X-CSRF-Token": csrfToken },
      });
      if (res.ok) {
        setActionMessage("Merchant notice archived.");
        await fetchAnnouncements();
      }
    } catch {
      // ignore
    }
  };

  const handleAllowlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetIp = newAllowIp.trim() || clientIp;
    const label = newAllowLabel.trim() || "Authorized Operator IP";
    try {
      const res = await fetch("/api/admin/allowlist-ip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({ ip: targetIp, label }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNewAllowIp("");
        setNewAllowLabel("");
        if (data.ips) setAllowlistedIps(data.ips);
        setActionMessage(`Allowlisted IP ${targetIp} (${label}).`);
        await fetchAdminData();
      } else {
        alert(data.error || "Failed adding allowlist IP.");
      }
    } catch {
      alert("Network error updating IP allowlist.");
    }
  };

  const handleRevokeIp = async (ip: string) => {
    try {
      const res = await fetch(`/api/admin/allowlist-ip?ip=${encodeURIComponent(ip)}`, {
        method: "DELETE",
        headers: { "X-CSRF-Token": csrfToken },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.ips) setAllowlistedIps(data.ips);
        setActionMessage(`Revoked IP ${ip} from allowlist.`);
        await fetchAdminData();
      }
    } catch {
      alert("Failed revoking IP allowlist entry.");
    }
  };

  const handleCityStatPin = async (cityName: string, currentPinned: boolean) => {
    try {
      const res = await fetch("/api/admin/telemetry", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({
          action: "pin",
          cityName,
          isPinned: !currentPinned,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.cityStats) {
        setCitySearchStats(data.cityStats);
      }
    } catch {
      // ignore
    }
  };

  const handleCityStatReset = async (cityName: string) => {
    try {
      const res = await fetch(`/api/admin/telemetry?city=${encodeURIComponent(cityName)}`, {
        method: "DELETE",
        headers: { "X-CSRF-Token": csrfToken },
      });
      const data = await res.json();
      if (res.ok && data.success && data.cityStats) {
        setCitySearchStats(data.cityStats);
        setActionMessage(`Reset city search stats for ${cityName}.`);
      }
    } catch {
      // ignore
    }
  };

  const handleStoreOverride = async (
    storeId: string,
    overrides: {
      sponsoredEarlyAccess?: boolean;
      liveSeatingStatus?: "AVAILABLE" | "LIMITED" | "BUSY" | "FULL";
      customSeatingNote?: string | null;
      clearPromos?: boolean;
      clearVideoUrl?: boolean;
    },
    feedbackLabel: string
  ) => {
    try {
      setLoadingStoreId(storeId);
      const res = await fetch("/api/admin/stores/override", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({ storeId, ...overrides }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMessage(feedbackLabel);
        await fetchAdminData();
      } else {
        alert(data.error || "Failed updating store override.");
      }
    } catch {
      alert("Network error applying store override.");
    } finally {
      setLoadingStoreId(null);
    }
  };

  const handleExportAuditLogs = (format: "csv" | "json", rows: AuditLogRow[]) => {
    const filename = `cxvre-audit-logs-${new Date().toISOString().slice(0, 10)}.${format}`;
    let blob: Blob;
    if (format === "json") {
      blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
    } else {
      const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
      const header = ["id", "action", "targetId", "actorIp", "details", "timestamp"].join(",");
      const lines = rows.map((r) =>
        [
          escapeCsv(r.id),
          escapeCsv(r.action),
          escapeCsv(r.target_id || r.targetId || ""),
          escapeCsv(r.actor_ip || r.actorIp || ""),
          escapeCsv(r.details || ""),
          escapeCsv(formatTimestamp(r.created_at || r.createdAt)),
        ].join(",")
      );
      blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Admin Session Unlock Gate
  const handleUnlockSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError("");
    setIsUnlocking(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          masterSecret: masterSecretInput.trim(),
          totpCode: totpCodeInput.trim() || undefined,
          backupCode: backupCodeInput.trim() || undefined,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        requiresTotp?: boolean;
        error?: string;
        csrfToken?: string;
        actor?: AdminActorState;
      };
      if (!res.ok || !data.success) {
        if (data.requiresTotp) {
          setRequiresTotp(true);
        }
        throw new Error(data.error || "Invalid master credentials.");
      }

      if (data.actor) {
        setActorContext(data.actor);
      }
      setIsUnlocked(true);
      setRequiresTotp(false);
      setTotpCodeInput("");
      setBackupCodeInput("");
      setCsrfToken(data.csrfToken || "");
      setMasterSecretInput("");
      await refreshAllQueues();
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Unlock failed.");
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleToggleShift = async () => {
    if (isClockingShift) return;
    setIsClockingShift(true);
    try {
      const action = activeShift ? "CLOCK_OUT" : "CLOCK_IN";
      const res = await fetch("/api/admin/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        const data = (await res.json()) as { activeShift?: StaffShiftRecord | null };
        setActiveShift(data.activeShift || null);
        setActionMessage(
          action === "CLOCK_IN"
            ? "Shift timer started (Time In recorded)."
            : "Shift clocked out and saved to Workforce Logs."
        );
      }
    } finally {
      setIsClockingShift(false);
    }
  };

  const handleEscalateItError = async (
    errorCode: string,
    summary: string,
    relatedStoreId?: string
  ) => {
    try {
      const res = await fetch("/api/admin/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queueType: "IT_ERROR",
          department: "IT_SUPPORT",
          priority: "HIGH",
          errorCode,
          relatedStoreId,
          subject: `IT Escalation: ${errorCode}`,
          summary,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { caseRecord?: AdminCaseRecord };
        setCasesRefreshSignal((n) => n + 1);
        setActionMessage(
          `Escalated ${errorCode} to IT Support (${data.caseRecord?.id || "New Case"}) and notified #it-alerts.`
        );
      }
    } catch {
      setActionMessage(`Failed escalating ${errorCode} to IT Support.`);
    }
  };

  const handleLockSession = async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      setIsUnlocked(false);
      setCsrfToken("");
      setInspectedStoreId(null);
    }
  };

  // 1-Click Authorize My Current IP
  const handleAuthorizeMyIp = async () => {
    try {
      setIpAuthorizedStatus("Authorizing IP in allowlist...");
      const res = await fetch("/api/admin/allowlist-ip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({
          ip: clientIp,
          label: "Admin Session Dynamic Self-Updater",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setIpAuthorizedStatus(`IP ${clientIp} permanently authorized in SQLite allowlist.`);
        fetchAdminData();
        setTimeout(() => setIpAuthorizedStatus(""), 4000);
      } else {
        setIpAuthorizedStatus("Failed to authorize IP.");
      }
    } catch (err) {
      console.error(err);
      setIpAuthorizedStatus("Error updating allowlist.");
    }
  };

  // Moderation Status Mutation with CSRF & HMAC
  const handleModerateStore = async (
    storeId: string,
    action: "APPROVE" | "DEACTIVATE" | "REVERT_PENDING",
    customReason?: string
  ) => {
    setLoadingStoreId(storeId);
    try {
      setActionMessage(`Processing ${action} on ${storeId}...`);
      const timestamp = Date.now();
      const fallbackSecret = "cxvre_master_mutation_secret_2025_local_key";
      const messageToSign = `${storeId}:${action}:${timestamp}`;
      const signature = await createHmacSha256Signature(messageToSign, fallbackSecret);

      const res = await fetch("/api/admin/moderate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({
          storeId,
          action,
          timestamp,
          signature,
          reason: customReason || `Admin Moderation: ${action}`,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setActionMessage(`Status updated: Store is now ${data.newStatus}`);
        setConfirmModal(null);
        setInspectorReason("");
        await fetchAdminData();
        setTimeout(() => setActionMessage(""), 4000);
      } else {
        alert(`Moderation failed: ${data.error}`);
        setActionMessage("");
      }
    } catch (err) {
      console.error(err);
      alert("Error submitting moderation action.");
      setActionMessage("");
    } finally {
      setLoadingStoreId(null);
    }
  };

  const handleResolveChangeReview = async (reviewId: string, action: "APPROVE" | "REJECT") => {
    try {
      const res = await fetch("/api/admin/change-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, action }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchChangeReviews();
        await fetchAdminData();
      } else {
        alert(`Action failed: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to resolve change review.");
    }
  };

  const handleResolveOwnershipClaim = async (
    claimId: string,
    action: "APPROVE" | "REJECT"
  ) => {
    const reason =
      action === "APPROVE"
        ? "Verified corporate domain & ownership proof."
        : "Insufficient domain or business registration proof.";
    try {
      const res = await fetch("/api/admin/ownership-claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: claimId, action, reason }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchOwnershipClaims();
        await fetchAdminData();
      } else {
        alert(data.error || "Failed resolving ownership claim.");
      }
    } catch {
      alert("Network error resolving ownership claim.");
    }
  };

  const handleResolveCategory = async (id: string, action: "APPROVE" | "REJECT") => {
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchCustomCategories();
        await fetchAdminData();
      } else {
        alert(data.error || "Failed to resolve category.");
      }
    } catch {
      alert("Network error resolving category.");
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim() || !newStaffEmail.trim()) return;

    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newStaffName.trim(),
          email: newStaffEmail.trim(),
          role: newStaffRole,
          menuVisibilityMode: newStaffVisibilityMode,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setCreatedStaffKey(data.rawKey);
        setNewStaffName("");
        setNewStaffEmail("");
        fetchStaff();
      } else {
        alert(`Staff creation failed: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
      alert("Error creating staff member.");
    }
  };

  const handleUpdateStaffConfig = async (
    staffId: string,
    updates: {
      role?: AdminRole;
      permissions?: AdminStaffPermissions;
      menuVisibilityMode?: AdminMenuVisibilityMode;
    }
  ) => {
    try {
      const res = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId, ...updates }),
      });
      if (res.ok) {
        fetchStaff();
        setActionMessage("Updated staff RBAC policy.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleStaff = async (staffId: string, currentStatus: boolean) => {
    try {
      const res = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId, isActive: !currentStatus }),
      });
      if (res.ok) fetchStaff();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteStaff = async (staffId: string) => {
    if (!confirm("Are you sure you want to revoke this staff member's access?")) return;
    try {
      const res = await fetch(`/api/admin/staff?id=${staffId}`, { method: "DELETE" });
      if (res.ok) fetchStaff();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSendSupportReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMessage || !replyInput.trim()) return;

    setIsSubmittingReply(true);
    try {
      const res = await fetch("/api/admin/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: selectedMessage.id,
          replyText: replyInput.trim(),
        }),
      });
      if (res.ok) {
        setReplyInput("");
        await fetchSupport();
        setSelectedMessage((prev) =>
          prev
            ? { ...prev, status: "REPLIED", replyText: replyInput.trim(), repliedAt: Date.now() }
            : null
        );
      }
    } catch (err) {
      console.error(err);
      alert("Failed to deliver reply.");
    } finally {
      setIsSubmittingReply(false);
    }
  };

  // Free OSINT Launchers
  const openMapsPin = (url: string) => window.open(url, "_blank");
  const openAppleMaps = (lat: number, lng: number, name: string) => {
    const appleUrl = `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(name)}`;
    window.open(appleUrl, "_blank");
  };
  const openStreetView = (lat: number, lng: number) => {
    const svUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
    window.open(svUrl, "_blank");
  };
  const openOsintSearch = (name: string, city?: string) => {
    const query = `"${name}" "${city || "Philippines"}"`;
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    window.open(searchUrl, "_blank");
  };

  // Global Omni-Search Filtering across Store Name, ID, City, Province, Category, Phone, and Email
  const q = adminSearch.toLowerCase().trim();
  const filteredStores = useMemo(() => {
    const isStoreTab =
      activeTab === "PENDING_REVIEW" ||
      activeTab === "VERIFIED" ||
      activeTab === "DEACTIVATED";
    const statusTarget = isStoreTab ? activeTab : "VERIFIED";
    const list = stores.filter((s) => s.verificationStatus === statusTarget);
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.city && s.city.toLowerCase().includes(q)) ||
        (s.province && s.province.toLowerCase().includes(q)) ||
        s.address.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.categoryTags && s.categoryTags.some((c: string) => c.toLowerCase().includes(q))) ||
        (s.phone && s.phone.toLowerCase().includes(q)) ||
        (s.email && s.email.toLowerCase().includes(q)) ||
        (s.ownerEmail && s.ownerEmail.toLowerCase().includes(q))
    );
  }, [stores, activeTab, q]);

  const inspectedStore = useMemo(
    () => stores.find((s) => s.id === inspectedStoreId) || null,
    [stores, inspectedStoreId]
  );

  const distinctAuditActions = useMemo(() => {
    const set = new Set<string>();
    for (const log of auditLogs) {
      if (log.action) set.add(log.action);
    }
    return Array.from(set).sort();
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((l) => {
      if (auditActionFilter !== "ALL" && l.action !== auditActionFilter) {
        return false;
      }
      if (!q) return true;
      const target = (l.target_id || l.targetId || "").toLowerCase();
      const ip = (l.actor_ip || l.actorIp || "").toLowerCase();
      return (
        l.action.toLowerCase().includes(q) ||
        target.includes(q) ||
        ip.includes(q) ||
        (l.details && l.details.toLowerCase().includes(q))
      );
    });
  }, [auditLogs, q, auditActionFilter]);

  const filteredChangeReviews = useMemo(() => {
    if (!q) return changeReviews;
    return changeReviews.filter(
      (r) =>
        r.storeName.toLowerCase().includes(q) ||
        r.storeId.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
    );
  }, [changeReviews, q]);

  const filteredOwnershipClaims = useMemo(() => {
    if (!q) return ownershipClaims;
    return ownershipClaims.filter(
      (c) =>
        c.storeName.toLowerCase().includes(q) ||
        c.storeId.toLowerCase().includes(q) ||
        c.claimantEmail.toLowerCase().includes(q) ||
        c.proofNotes.toLowerCase().includes(q)
    );
  }, [ownershipClaims, q]);

  const filteredSupport = useMemo(() => {
    if (!q) return supportMessages;
    return supportMessages.filter(
      (m) =>
        m.senderName.toLowerCase().includes(q) ||
        m.senderEmail.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q)
    );
  }, [supportMessages, q]);

  // Badge Counters
  const pendingReviewCount = stores.filter((s) => s.verificationStatus === "PENDING_REVIEW").length;
  const verifiedStoresCount = stores.filter((s) => s.verificationStatus === "VERIFIED").length;
  const deactivatedStoresCount = stores.filter((s) => s.verificationStatus === "DEACTIVATED").length;
  const pendingChangesCount = changeReviews.filter((c) => c.status === "PENDING").length;
  const pendingClaimsCount = ownershipClaims.filter((c) => c.status === "PENDING").length;
  const pendingCategoriesCount = customCategories.filter((c) => c.status === "PENDING_APPROVAL").length;
  const pendingReportsCount = reports.filter((r) => r.status === "PENDING").length;
  const unreadSupportCount = supportMessages.filter((m) => m.status === "UNREAD").length;
  const activeMerchantsCount = useMemo(() => {
    const owners = new Set(
      stores
        .filter((s) => s.verificationStatus === "VERIFIED")
        .map((s) => (s.ownerEmail || s.email).toLowerCase())
    );
    return Math.max(owners.size, verifiedStoresCount > 0 ? 1 : 0);
  }, [stores, verifiedStoresCount]);

  const NAV_DOMAINS: Array<{
    domain: string;
    items: Array<{
      id: AdminTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeTone?: "amber" | "blue" | "emerald" | "rose" | "stone";
    }>;
  }> = [
    {
      domain: "Verification & Queues",
      items: [
        {
          id: "WORK_QUEUES",
          label: "Case Work Queues",
          icon: Inbox,
        },
        {
          id: "PENDING_REVIEW",
          label: "Pending Review",
          icon: ShieldCheck,
          badge: pendingReviewCount,
          badgeTone: "amber",
        },
        {
          id: "CHANGE_REVIEWS",
          label: "Change Reviews",
          icon: GitPullRequest,
          badge: pendingChangesCount,
          badgeTone: "blue",
        },
        {
          id: "OWNERSHIP_CLAIMS",
          label: "Ownership Claims",
          icon: ArrowRightLeft,
          badge: pendingClaimsCount,
          badgeTone: "amber",
        },
        {
          id: "CATEGORIES",
          label: "Category Queue",
          icon: Tag,
          badge: pendingCategoriesCount,
          badgeTone: "amber",
        },
        {
          id: "REPORTED",
          label: "Safe Harbor Queue",
          icon: AlertTriangle,
          badge: pendingReportsCount,
          badgeTone: "rose",
        },
      ],
    },
    {
      domain: "Directory Management",
      items: [
        {
          id: "VERIFIED",
          label: "Verified Places",
          icon: CheckCircle2,
          badge: verifiedStoresCount,
          badgeTone: "emerald",
        },
        {
          id: "DEACTIVATED",
          label: "Deactivated Stores",
          icon: Lock,
          badge: deactivatedStoresCount,
          badgeTone: "stone",
        },
      ],
    },
    {
      domain: "Operations & Policy",
      items: [
        {
          id: "TELEMETRY",
          label: "Platform Telemetry",
          icon: BarChart3,
        },
        {
          id: "SUPPORT",
          label: "Support Inbox",
          icon: Mail,
          badge: unreadSupportCount,
          badgeTone: "rose",
        },
        {
          id: "ANNOUNCEMENTS",
          label: "Merchant Notices",
          icon: Megaphone,
          badge: announcements.length,
          badgeTone: "stone",
        },
        {
          id: "AUDIT",
          label: "Audit Trail",
          icon: FileText,
        },
        {
          id: "STAFF",
          label: "Staff & Access",
          icon: Users,
        },
        {
          id: "ADS_SPOTLIGHTS",
          label: "Ads & Spotlights",
          icon: ArrowUpRight,
          badge: earlyAccessMerchants.length,
          badgeTone: "amber",
        },
        {
          id: "POLICIES",
          label: "Policies & Legal CMS",
          icon: FileText,
        },
        {
          id: "SECURITY_2FA",
          label: "2FA & Credentials",
          icon: KeyRound,
        },
      ],
    },
  ];

  const isTabAllowed = (tab: AdminTab): boolean => {
    if (actorContext.isOwner || actorContext.actorRole === "SUPER_ADMIN") return true;
    if (tab === "SECURITY_2FA") return true;
    const permKey = TAB_PERM_MAP[tab];
    return actorContext.permissions.tabs.includes(permKey);
  };

  const activeNavLabel =
    NAV_DOMAINS.flatMap((d) => d.items).find((i) => i.id === activeTab)?.label ||
    "Pending Review";

  // Console Unlock Gate (If locked)
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-[#0D0D0C] text-[#F5F3EF] flex flex-col justify-between p-6">
        <div className="max-w-md w-full m-auto bento-card-static p-8 sm:p-10 rounded-3xl bg-[#141413] border border-white/10 space-y-6 text-center shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto text-amber-400">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-display font-bold text-white">
              Authenticate Stealth Moderation Console
            </h1>
            <p className="text-xs text-stone-400">
              Enter your master operational passphrase or staff access key (`cxvre_mod_...`) to unlock queues and case tools.
            </p>
          </div>

          <form onSubmit={handleUnlockSession} className="space-y-4">
            <input
              type="password"
              value={masterSecretInput}
              onChange={(e) => setMasterSecretInput(e.target.value)}
              placeholder="Master passphrase or staff key..."
              className="w-full px-4 py-3 rounded-2xl bg-black/50 border border-white/10 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:ring-1 focus:ring-white/30 font-mono text-center"
              required
            />

            {requiresTotp && (
              <div className="space-y-2.5 text-left p-3.5 rounded-2xl bg-white/[0.03] border border-amber-500/30">
                <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300 block">
                  2FA Authenticator Code Required
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={totpCodeInput}
                  onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, ""))}
                  placeholder="6-digit TOTP code"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 text-sm text-white font-mono tracking-widest text-center"
                />
                <input
                  type="text"
                  value={backupCodeInput}
                  onChange={(e) => setBackupCodeInput(e.target.value)}
                  placeholder="Or single-use backup code (XXXX-XXXX)"
                  className="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-stone-300 font-mono text-center"
                />
              </div>
            )}

            {unlockError && (
              <p className="text-xs text-rose-400 font-medium">{unlockError}</p>
            )}

            <button
              type="submit"
              disabled={isUnlocking}
              className="w-full py-3 rounded-full bg-[#F5F3EF] text-[#0F0F0E] font-semibold text-xs hover:bg-white transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isUnlocking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span>Unlock Enterprise Console</span>
              )}
            </button>
          </form>

          <p className="text-[11px] font-mono text-stone-500">
            Client IP: {clientIp} ({failoverUsed || "Direct Allowlist"})
          </p>
        </div>

        <footer className="text-center text-[11px] font-mono text-stone-500 py-3 border-t border-white/[0.06]">
          CXVRE Compliance &amp; Policy Engine • RA 11967 Safe Harbor • RA 10173 Zero-PII Architecture
        </footer>
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden bg-[#0D0D0C] text-stone-100 flex flex-col">
      {/* 4.2 Enterprise Top Utility Bar */}
      <header className="sticky top-0 z-40 h-16 bg-[#121211]/95 backdrop-blur-xl border-b border-white/[0.08] px-4 lg:px-6 flex items-center justify-between gap-4">
        {/* Left: Workspace Badge & Active View Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
            className="lg:hidden p-2 rounded-xl bg-white/[0.04] border border-white/10 text-stone-300 hover:text-white cursor-pointer"
            aria-label="Toggle Navigation Rail"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-mono font-semibold text-white">
              CXVRE • Moderation Console
            </span>
          </div>

          <ChevronRight className="w-3.5 h-3.5 text-stone-600 hidden sm:block shrink-0" />
          <span className="text-xs font-semibold text-stone-300 truncate hidden sm:block">
            {activeNavLabel}
          </span>
        </div>

        {/* Center: Full-Width Global Omni-Search Bar (Cmd/Ctrl + K) */}
        <div className="flex-1 max-w-xl">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500" />
            <input
              ref={searchInputRef}
              type="text"
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="Omni-Search stores, IDs, cities, categories, phone, email... (Ctrl+K)"
              className="w-full pl-9 pr-14 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-white/30 transition"
            />
            {adminSearch ? (
              <button
                type="button"
                onClick={() => setAdminSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            ) : (
              <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-mono text-stone-400">
                ⌘K
              </kbd>
            )}
          </div>
        </div>

        {/* Right: Shift Clock, Team Comms, Refresh, Client IP Indicator, Lock Console */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden xl:inline-flex items-center rounded-lg bg-white/[0.04] border border-white/10 px-2.5 py-1 text-[10px] font-mono text-stone-300">
            {actorContext.actorRole}
          </span>

          <button
            type="button"
            onClick={() => void handleToggleShift()}
            disabled={isClockingShift}
            title={activeShift ? "Clock Out of Current Shift" : "Clock In to Start Shift"}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              activeShift
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25"
                : "bg-white/[0.04] border-white/10 text-stone-300 hover:bg-white/[0.08]"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {activeShift ? "Time Out" : "Time In"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCommsOpen(true)}
            title="Open Internal Ops & Incident Comms"
            className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-semibold text-amber-300 flex items-center gap-1.5 transition cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Team Comms</span>
          </button>

          <button
            type="button"
            onClick={refreshAllQueues}
            title="Refresh Queues & Telemetry"
            className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-stone-300 hover:text-white transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={handleAuthorizeMyIp}
            title="Click to permanently bind current IP in SQLite allowlist"
            className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-800/40 text-[11px] font-mono text-emerald-300 transition cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>{clientIp} • Authorized</span>
          </button>

          <button
            type="button"
            onClick={handleLockSession}
            className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-rose-950/50 border border-white/10 hover:border-rose-800/40 text-xs font-medium text-stone-300 hover:text-rose-200 flex items-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lock Console</span>
          </button>
        </div>
      </header>

      {/* Main Enterprise Workbench Shell: Left Navigation Rail + Center Canvas + Right Inspector */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Mobile Slide-Out Drawer Backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* 4.1 Persistent Left Sidebar Navigation Rail (w-64 shrink-0 border-r) */}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-40 w-64 shrink-0 bg-[#121211] border-r border-white/[0.08] flex flex-col justify-between p-4 transition-transform duration-200 ${
            mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div className="space-y-6 overflow-y-auto enterprise-scroll enterprise-scroll-gutter pr-1">
            {NAV_DOMAINS.map((group) => (
              <div key={group.domain} className="space-y-1.5">
                <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  {group.domain}
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const allowed = isTabAllowed(item.id);
                    if (!allowed && actorContext.menuVisibilityMode === "HIDE") {
                      return null;
                    }
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!allowed}
                        title={!allowed ? `Locked for role ${actorContext.actorRole}` : undefined}
                        onClick={() => {
                          if (!allowed) return;
                          setActiveTab(item.id);
                          setMobileNavOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium transition ${
                          !allowed
                            ? "opacity-45 text-stone-500 cursor-not-allowed"
                            : isActive
                              ? "bg-[#F5F3EF] text-[#0F0F0E] font-semibold shadow-sm cursor-pointer"
                              : "text-stone-400 hover:text-white hover:bg-white/[0.04] cursor-pointer"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </div>
                        {!allowed ? (
                          <Lock className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                        ) : (
                          typeof item.badge === "number" && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                                isActive
                                  ? "bg-black/15 text-black"
                                  : item.badgeTone === "amber"
                                  ? "bg-amber-500/20 text-amber-300"
                                  : item.badgeTone === "blue"
                                  ? "bg-blue-500/20 text-blue-300"
                                  : item.badgeTone === "emerald"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : item.badgeTone === "rose"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-white/10 text-stone-400"
                              }`}
                            >
                              {item.badge}
                            </span>
                          )
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-white/[0.08] space-y-2 text-[11px] text-stone-500">
            <div className="flex items-center justify-between font-mono">
              <span>RA 11967 Safe Harbor</span>
              <span className="text-emerald-400">Active</span>
            </div>
            <div className="flex items-center justify-between font-mono">
              <span>Zero-PII Relay</span>
              <span className="text-emerald-400">Enforced</span>
            </div>
          </div>
        </aside>

        {/* Center Workspace Content + Optional Right Split-Pane Inspector */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto enterprise-scroll">
          {/* Status Toast Bar */}
          {(ipAuthorizedStatus || actionMessage) && (
            <div className="px-6 pt-4 flex flex-wrap gap-3">
              {ipAuthorizedStatus && (
                <div className="px-4 py-2 rounded-xl bg-emerald-950/50 border border-emerald-800/40 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{ipAuthorizedStatus}</span>
                </div>
              )}
              {actionMessage && (
                <div className="px-4 py-2 rounded-xl bg-blue-950/50 border border-blue-800/40 text-blue-300 text-xs flex items-center gap-3">
                  <Activity className="w-3.5 h-3.5 shrink-0" />
                  <span>{actionMessage}</span>
                  {actionMessage.includes("CXV-") && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleEscalateItError("CXV-ADM-400", actionMessage)
                      }
                      className="ml-2 rounded-lg bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30"
                    >
                      Escalate to IT Department
                    </button>
                  )}
                </div>
              )}
              {actorContext.permissions.canEscalateIt && (
                <button
                  type="button"
                  onClick={() =>
                    void handleEscalateItError(
                      "CXV-OPS-001",
                      `Manual IT Escalation initiated from ${activeNavLabel} by ${actorContext.actorName}`
                    )
                  }
                  className="ml-auto px-3 py-1.5 rounded-xl bg-rose-950/40 hover:bg-rose-900/50 border border-rose-800/40 text-[11px] font-semibold text-rose-300 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Escalate to IT Dept</span>
                </button>
              )}
            </div>
          )}

          {/* 4.2 Executive KPI Summary Strip (5 Compact Metric Cards) */}
          <div className="px-6 pt-5 pb-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab("PENDING_REVIEW")}
              className="p-3.5 rounded-2xl bg-[#141413] hover:bg-white/[0.04] border border-white/[0.08] text-left transition cursor-pointer"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                Pending Verification
              </span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xl font-display font-bold text-amber-400">
                  {pendingReviewCount}
                </span>
                <span className="text-[10px] font-mono text-stone-500">Queue</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("VERIFIED")}
              className="p-3.5 rounded-2xl bg-[#141413] hover:bg-white/[0.04] border border-white/[0.08] text-left transition cursor-pointer"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                Verified Directory
              </span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xl font-display font-bold text-emerald-400">
                  {verifiedStoresCount}
                </span>
                <span className="text-[10px] font-mono text-stone-500">Live</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("CHANGE_REVIEWS")}
              className="p-3.5 rounded-2xl bg-[#141413] hover:bg-white/[0.04] border border-white/[0.08] text-left transition cursor-pointer"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                Pending Changes
              </span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xl font-display font-bold text-blue-400">
                  {pendingChangesCount + pendingClaimsCount}
                </span>
                <span className="text-[10px] font-mono text-stone-500">Diffs &amp; Claims</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("REPORTED")}
              className="p-3.5 rounded-2xl bg-[#141413] hover:bg-white/[0.04] border border-white/[0.08] text-left transition cursor-pointer"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                Safe Harbor Notices
              </span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xl font-display font-bold text-rose-400">
                  {pendingReportsCount}
                </span>
                <span className="text-[10px] font-mono text-stone-500">RA 11967</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("TELEMETRY")}
              className="p-3.5 rounded-2xl bg-[#141413] hover:bg-white/[0.04] border border-white/[0.08] text-left transition cursor-pointer col-span-2 sm:col-span-1"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                Active Merchants
              </span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xl font-display font-bold text-white">
                  {activeMerchantsCount}
                </span>
                <span className="text-[10px] font-mono text-emerald-400">Umbrella &amp; Single</span>
              </div>
            </button>
          </div>

          {/* Split-Pane Main Workspace */}
          <div className="flex-1 flex min-h-0 px-6 py-4 gap-6">
            {/* Primary Table / Queue Viewport */}
            <div className="flex-1 min-w-0 overflow-x-auto enterprise-scroll">
              <SectionErrorBoundary
                fallbackCode="CXV-ADM-501"
                sectionTitle={`Admin Workbench (${activeNavLabel})`}
                onEscalate={({ code, message, section }) =>
                  void handleEscalateItError(code, `${section}: ${message}`)
                }
              >
              {/* STORE DIRECTORY QUEUES: PENDING_REVIEW, VERIFIED, DEACTIVATED */}
              {(activeTab === "PENDING_REVIEW" ||
                activeTab === "VERIFIED" ||
                activeTab === "DEACTIVATED") && (
                <div className="rounded-2xl bg-[#141413] border border-white/[0.08] overflow-hidden shadow-lg">
                  <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-display font-semibold text-white">
                        {activeNavLabel} ({filteredStores.length})
                      </h2>
                      <p className="text-[11px] text-stone-400">
                        Click any record row to open the Right-Side OSINT Verification &amp; Action Inspector.
                      </p>
                    </div>
                  </div>

                  {filteredStores.length === 0 ? (
                    <div className="p-12 text-center text-xs text-stone-500">
                      Zero establishments matching criteria in this queue.
                    </div>
                  ) : (
                    <div className="overflow-x-auto enterprise-scroll">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.08] bg-black/30 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                            <th className="py-3 px-4">Establishment &amp; Category</th>
                            <th className="py-3 px-4">Location &amp; Coordinates</th>
                            <th className="py-3 px-4">Merchant Contact</th>
                            <th className="py-3 px-4">Submitted / Verified Date</th>
                            <th className="py-3 px-4">Status Badge</th>
                            <th className="py-3 px-4 text-right">Quick Inspect</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {filteredStores.map((store) => {
                            const isSelected = inspectedStoreId === store.id;
                            return (
                              <tr
                                key={store.id}
                                onClick={() => setInspectedStoreId(store.id)}
                                className={`transition cursor-pointer ${
                                  isSelected
                                    ? "bg-white/[0.08]"
                                    : "hover:bg-white/[0.03]"
                                }`}
                              >
                                <td className="py-3.5 px-4">
                                  <div className="font-semibold text-white">
                                    {store.name}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-medium text-stone-300">
                                      {store.category}
                                    </span>
                                    <span className="font-mono text-[10px] text-stone-500">
                                      {store.id}
                                    </span>
                                  </div>
                                </td>

                                <td className="py-3.5 px-4">
                                  <div className="text-stone-300 truncate max-w-[220px]">
                                    {store.address}
                                  </div>
                                  <div className="text-[11px] text-stone-500 font-mono">
                                    {store.city || "Philippines"}
                                    {store.province ? `, ${store.province}` : ""} •{" "}
                                    {store.latitude.toFixed(4)}, {store.longitude.toFixed(4)}
                                  </div>
                                </td>

                                <td className="py-3.5 px-4">
                                  <div className="text-stone-300 font-mono text-[11px]">
                                    {store.ownerEmail || store.email}
                                  </div>
                                  <div className="text-stone-500 font-mono text-[10px]">
                                    {store.phone}
                                  </div>
                                </td>

                                <td className="py-3.5 px-4 font-mono text-[11px] text-stone-400">
                                  {formatTimestamp(store.verifiedAt || store.createdAt)}
                                </td>

                                <td className="py-3.5 px-4">
                                  {store.verificationStatus === "VERIFIED" ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-950/60 text-emerald-300 border border-emerald-800/40">
                                      <ShieldCheck className="w-3 h-3" />
                                      <span>Verified</span>
                                    </span>
                                  ) : store.verificationStatus === "PENDING_REVIEW" ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-950/60 text-amber-300 border border-amber-800/40">
                                      <span>Pending Review</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-950/60 text-rose-300 border border-rose-800/40">
                                      <span>Deactivated</span>
                                    </span>
                                  )}
                                </td>

                                <td className="py-3.5 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setInspectedStoreId(store.id);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-stone-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>Inspect</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* OWNERSHIP CLAIMS QUEUE */}
              {activeTab === "OWNERSHIP_CLAIMS" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4 shrink-0 text-amber-400" />
                    <span>
                      Proof-of-Ownership Claims allow verified merchants to relink existing listings after domain/business verification. Approving a claim immediately links the store to the claimant&apos;s umbrella account.
                    </span>
                  </div>

                  {filteredOwnershipClaims.length === 0 ? (
                    <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-12 text-center text-xs text-stone-400">
                      Zero ownership transfer claims in queue.
                    </div>
                  ) : (
                    filteredOwnershipClaims.map((claim) => (
                      <div
                        key={claim.id}
                        className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="space-y-1">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                claim.status === "PENDING"
                                  ? "bg-amber-950/60 text-amber-300 border border-amber-800/40"
                                  : claim.status === "APPROVED"
                                  ? "bg-emerald-950/60 text-emerald-300"
                                  : "bg-rose-950/60 text-rose-300"
                              }`}
                            >
                              {claim.status}
                            </span>
                            <h3 className="text-base font-semibold text-white pt-1">
                              {claim.storeName}{" "}
                              <span className="text-xs font-mono text-stone-400">
                                ({claim.storeId})
                              </span>
                            </h3>
                            <p className="text-xs text-stone-400 font-mono">
                              Claimant Email: <span className="text-white">{claim.claimantEmail}</span> •
                              Account ID: {claim.claimantMerchantId} • Submitted:{" "}
                              {formatTimestamp(claim.createdAt)}
                            </p>
                            {claim.domainVerified && (
                              <p className="text-xs text-emerald-400 font-mono">
                                Domain Submitted: {claim.domainVerified}
                              </p>
                            )}
                          </div>

                          {claim.status === "PENDING" && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleResolveOwnershipClaim(claim.id, "APPROVE")}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve &amp; Relink Store</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResolveOwnershipClaim(claim.id, "REJECT")}
                                className="px-4 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="p-4 rounded-xl bg-black/40 border border-white/[0.06] text-xs text-stone-300 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                            Proof of Ownership &amp; Verification Notes:
                          </span>
                          <p className="whitespace-pre-wrap">{claim.proofNotes}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* CHANGE REVIEWS QUEUE */}
              {activeTab === "CHANGE_REVIEWS" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 flex items-center gap-2">
                    <GitPullRequest className="w-4 h-4 shrink-0 text-blue-400" />
                    <span>
                      Store Change Reviews track merchant edits submitted for verified establishments. Review the attribute diff before publishing.
                    </span>
                  </div>

                  {filteredChangeReviews.length === 0 ? (
                    <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-12 text-center text-xs text-stone-400">
                      Zero pending store change reviews.
                    </div>
                  ) : (
                    filteredChangeReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                rev.status === "PENDING"
                                  ? "bg-amber-950/60 text-amber-300 border border-amber-800/40"
                                  : rev.status === "APPROVED"
                                  ? "bg-emerald-950/60 text-emerald-300"
                                  : "bg-rose-950/60 text-rose-300"
                              }`}
                            >
                              {rev.status}
                            </span>
                            <h4 className="text-base font-semibold text-[#F5F3EF] pt-1">
                              {rev.storeName}
                            </h4>
                            <p className="text-xs text-stone-400 font-mono">
                              Store ID: {rev.storeId} • Submitted: {formatTimestamp(rev.createdAt)}
                            </p>
                          </div>

                          {rev.status === "PENDING" && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleResolveChangeReview(rev.id, "APPROVE")}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve Changes</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResolveChangeReview(rev.id, "REJECT")}
                                className="px-3.5 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="p-4 rounded-2xl bg-black/40 border border-white/[0.06] space-y-3 text-xs">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                            Modified Attributes Diff:
                          </span>
                          <div className="grid grid-cols-1 gap-2 font-mono text-[11px]">
                            {Object.entries(rev.changedFields).map(([fieldName, diff]) => (
                              <div
                                key={fieldName}
                                className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] space-y-1"
                              >
                                <span className="font-semibold text-stone-300 block">
                                  {fieldName}:
                                </span>
                                <div className="flex flex-col gap-1 pl-2">
                                  <span className="text-rose-400 line-through">
                                    - {JSON.stringify(diff.old)}
                                  </span>
                                  <span className="text-emerald-400">
                                    + {JSON.stringify(diff.new)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* CUSTOM CATEGORIES QUEUE */}
              {activeTab === "CATEGORIES" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-center gap-2">
                    <Tag className="w-4 h-4 shrink-0 text-amber-400" />
                    <span>
                      Custom categories submitted by merchants during registration or updates. Approve to promote into the global CXVRE category taxonomy.
                    </span>
                  </div>

                  {customCategories.length === 0 ? (
                    <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-12 text-center text-xs text-stone-400">
                      Zero custom categories in queue.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {customCategories.map((cat) => {
                        const catName = cat.categoryName || cat.category_name || "Custom Category";
                        const storeName =
                          cat.submittedByStoreName || cat.submitted_by_store_name || "Merchant";
                        const storeId = cat.submittedByStoreId || cat.submitted_by_store_id || "";
                        const created = cat.createdAt || cat.created_at;
                        return (
                          <div
                            key={cat.id}
                            className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                    cat.status === "PENDING_APPROVAL"
                                      ? "bg-amber-950/60 text-amber-300 border border-amber-800/40"
                                      : cat.status === "APPROVED"
                                      ? "bg-emerald-950/60 text-emerald-300"
                                      : "bg-rose-950/60 text-rose-300"
                                  }`}
                                >
                                  {cat.status === "PENDING_APPROVAL"
                                    ? "Pending Approval"
                                    : cat.status}
                                </span>
                                <h4 className="text-base font-bold text-[#F5F3EF] pt-1">
                                  {catName}
                                </h4>
                                <p className="text-xs text-stone-400">
                                  Submitted by:{" "}
                                  <span className="text-white font-medium">{storeName}</span>
                                </p>
                                <p className="text-[10px] text-stone-500 font-mono">
                                  Store ID: {storeId} • {formatTimestamp(created)}
                                </p>
                              </div>

                              {cat.status === "PENDING_APPROVAL" && (
                                <div className="flex flex-col gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleResolveCategory(cat.id, "APPROVE")}
                                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Approve</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleResolveCategory(cat.id, "REJECT")}
                                    className="px-3.5 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SAFE HARBOR QUEUE */}
              {activeTab === "REPORTED" && (
                <div className="space-y-4">
                  {reports.length === 0 ? (
                    <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-12 text-center text-xs text-stone-400">
                      Zero pending Safe Harbor notices.
                    </div>
                  ) : (
                    reports.map((rep) => (
                      <div
                        key={rep.id}
                        className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1">
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-950/60 text-rose-300">
                              {rep.reason}
                            </span>
                            <h4 className="text-base font-medium text-[#F5F3EF] pt-1">
                              {rep.storeName || `Establishment (${rep.storeId})`}
                            </h4>
                            <p className="text-xs text-stone-400 font-mono">
                              Reporter: {rep.reporterContact || rep.reporterEmail || "Anonymous Citizen"} •
                              Filed: {formatTimestamp(rep.createdAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInspectedStoreId(rep.storeId)}
                              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-xs text-stone-200 cursor-pointer"
                            >
                              Inspect Store
                            </button>
                            <span className="text-xs font-mono text-stone-500">{rep.status}</span>
                          </div>
                        </div>

                        {rep.details && (
                          <p className="text-xs text-stone-300 bg-white/[0.02] p-3 rounded-xl border border-white/[0.04]">
                            {rep.details}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* PLATFORM TELEMETRY */}
              {activeTab === "TELEMETRY" && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-6 rounded-2xl bg-[#141413] border border-white/[0.08] space-y-2">
                      <span className="text-xs font-semibold text-stone-400 uppercase tracking-wider block">
                        Total Listings
                      </span>
                      <div className="text-3xl font-display font-bold text-white">
                        {telemetry?.totalStores ?? stores.length}
                      </div>
                      <span className="text-[11px] text-emerald-400">100% Zero-Tax Discovery</span>
                    </div>

                    <div className="p-6 rounded-2xl bg-[#141413] border border-white/[0.08] space-y-2">
                      <span className="text-xs font-semibold text-stone-400 uppercase tracking-wider block">
                        Verified Venues
                      </span>
                      <div className="text-3xl font-display font-bold text-emerald-400">
                        {telemetry?.verifiedStores ?? verifiedStoresCount}
                      </div>
                      <span className="text-[11px] text-stone-400">Physical OSINT Confirmed</span>
                    </div>

                    <div className="p-6 rounded-2xl bg-[#141413] border border-white/[0.08] space-y-2">
                      <span className="text-xs font-semibold text-stone-400 uppercase tracking-wider block">
                        Relayed Appointments
                      </span>
                      <div className="text-3xl font-display font-bold text-blue-400">
                        {telemetry?.relayedAppointments ?? 0}
                      </div>
                      <span className="text-[11px] text-stone-400 font-mono">
                        Zero Customer PII Stored
                      </span>
                    </div>

                    <div className="p-6 rounded-2xl bg-[#141413] border border-white/[0.08] space-y-2">
                      <span className="text-xs font-semibold text-stone-400 uppercase tracking-wider block">
                        Audit Log Events
                      </span>
                      <div className="text-3xl font-display font-bold text-amber-400">
                        {telemetry?.totalAudits ?? auditLogs.length}
                      </div>
                      <span className="text-[11px] text-stone-400 font-mono">
                        Immutable SQLite Ledger
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 sm:p-8 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-display font-bold text-white">
                          Search &amp; City Discovery Telemetry Manager
                        </h3>
                        <p className="text-xs text-stone-400">
                          Pin priority hubs to landing page Trending Cities or reset anomalous search spikes. Zero user IPs stored.
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-stone-500">
                        {citySearchStats.length} tracked hubs
                      </span>
                    </div>

                    {citySearchStats.length === 0 ? (
                      <div className="p-6 rounded-xl bg-black/30 border border-white/[0.06] text-center text-xs text-stone-500">
                        No city search activity recorded yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06] text-xs">
                        {citySearchStats.map((stat) => (
                          <div
                            key={stat.cityName}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5">
                              <MapPin className="w-3.5 h-3.5 text-[#C26D53]" />
                              <span className="font-semibold text-white">{stat.cityName}</span>
                              {stat.isPinned && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/60 text-amber-300 border border-amber-800/40">
                                  Pinned
                                </span>
                              )}
                              <span className="text-stone-400 font-mono text-[11px]">
                                • {stat.searchCount} searches
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleCityStatPin(stat.cityName, stat.isPinned)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition ${
                                  stat.isPinned
                                    ? "bg-amber-950/60 text-amber-300 border-amber-700/50 hover:bg-amber-900/60"
                                    : "bg-white/[0.04] text-stone-300 border-white/10 hover:bg-white/[0.08]"
                                }`}
                              >
                                <Pin className="w-3 h-3" />
                                <span>{stat.isPinned ? "Unpin" : "Pin Chip"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCityStatReset(stat.cityName)}
                                className="px-3 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border border-rose-800/40 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-8 space-y-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#5B8266] uppercase tracking-wider">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Data Minimization &amp; Compliance Telemetry Guarantee</span>
                    </div>
                    <h3 className="text-xl font-display font-bold text-white">
                      Philippine RA 10173 Strictly Enforced
                    </h3>
                    <p className="text-xs sm:text-sm text-stone-400 leading-relaxed">
                      The metrics presented here are purely aggregate operational counters. CXVRE maintains zero persistent plaintext customer profiles, zero contact graphs, and zero tracking cookies. Reservation payloads are relayed privately in encrypted form, strictly adhering to Section 11 of the Data Privacy Act of 2012.
                    </p>
                  </div>
                </div>
              )}

              {/* MERCHANT NOTICES BROADCAST COMPOSER */}
              {activeTab === "ANNOUNCEMENTS" && (
                <div className="space-y-6">
                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-[#C26D53]" />
                      <div>
                        <h3 className="text-sm font-semibold text-[#F5F3EF]">
                          Publish Merchant Notice
                        </h3>
                        <p className="text-xs text-stone-400">
                          Broadcast official updates directly to every verified merchant&apos;s System Inbox inside /merchant/dashboard.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handlePublishNotice} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          value={noticeTitle}
                          onChange={(e) => setNoticeTitle(e.target.value)}
                          placeholder="Notice title (e.g. Scheduled API Maintenance Window)"
                          required
                          className="sm:col-span-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-stone-500 focus:outline-none"
                        />
                        <select
                          value={noticeCategory}
                          onChange={(e) =>
                            setNoticeCategory(
                              e.target.value as
                                | "UPDATE"
                                | "MAINTENANCE"
                                | "FEATURE"
                                | "SECURITY"
                                | "COMPLIANCE"
                            )
                          }
                          className="px-3.5 py-2.5 rounded-xl bg-[#1A1918] border border-white/10 text-xs text-white focus:outline-none"
                        >
                          <option value="UPDATE">UPDATE</option>
                          <option value="MAINTENANCE">MAINTENANCE</option>
                          <option value="FEATURE">FEATURE</option>
                          <option value="SECURITY">SECURITY</option>
                          <option value="COMPLIANCE">COMPLIANCE</option>
                        </select>
                      </div>

                      <textarea
                        rows={3}
                        value={noticeContent}
                        onChange={(e) => setNoticeContent(e.target.value)}
                        placeholder="Write clear, actionable details for merchants..."
                        required
                        className="w-full p-3.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-stone-500 focus:outline-none"
                      />

                      <button
                        type="submit"
                        disabled={isPublishingNotice}
                        className="px-5 py-2.5 rounded-xl bg-[#C26D53] hover:bg-[#b05d44] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {isPublishingNotice ? "Publishing..." : "Broadcast to Merchant Inbox"}
                        </span>
                      </button>
                    </form>
                  </div>

                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4">
                    <h3 className="text-sm font-semibold text-[#F5F3EF]">
                      Active Platform Announcements ({announcements.length})
                    </h3>
                    {announcements.length === 0 ? (
                      <div className="py-8 text-center text-xs text-stone-500">
                        No active merchant notices right now.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06] text-xs">
                        {announcements.map((ann) => (
                          <div
                            key={ann.id}
                            className="py-3.5 flex items-start justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.06] text-stone-200 border border-white/10">
                                  {ann.category}
                                </span>
                                <span className="font-semibold text-white">{ann.title}</span>
                              </div>
                              <p className="text-stone-400 leading-relaxed">{ann.content}</p>
                              <span className="text-[10px] text-stone-500 font-mono block">
                                Published {formatTimestamp(ann.createdAt)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleArchiveNotice(ann.id)}
                              className="px-3 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 text-[11px] font-semibold shrink-0 cursor-pointer"
                            >
                              Archive
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SUPPORT INBOX */}
              {activeTab === "SUPPORT" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 rounded-2xl bg-[#141413] border border-white/[0.08] p-4 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                      <span className="text-xs font-semibold text-stone-300">
                        Inbound Inquiries ({filteredSupport.length})
                      </span>
                      <span className="text-[11px] text-stone-500 font-mono">hi@cxvre.com</span>
                    </div>

                    <div className="space-y-2 max-h-[500px] overflow-y-auto enterprise-scroll pr-1">
                      {filteredSupport.length === 0 ? (
                        <div className="p-8 text-center text-xs text-stone-500">
                          No support tickets found.
                        </div>
                      ) : (
                        filteredSupport.map((msg) => (
                          <button
                            key={msg.id}
                            type="button"
                            onClick={() => setSelectedMessage(msg)}
                            className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1.5 ${
                              selectedMessage?.id === msg.id
                                ? "bg-white/[0.08] border-white/20 text-white"
                                : "bg-white/[0.02] border-white/[0.06] text-stone-400 hover:bg-white/[0.04]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-xs text-stone-200 truncate">
                                {msg.senderName}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                  msg.status === "UNREAD"
                                    ? "bg-[#C26D53] text-white"
                                    : msg.status === "REPLIED"
                                    ? "bg-emerald-950/60 text-emerald-300"
                                    : "bg-white/[0.05] text-stone-400"
                                }`}
                              >
                                {msg.status}
                              </span>
                            </div>
                            <p className="text-xs text-stone-300 font-medium truncate">
                              {msg.subject}
                            </p>
                            <span className="text-[10px] text-stone-500 font-mono block">
                              {formatTimestamp(msg.createdAt)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-7 rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-6 flex flex-col justify-between">
                    {selectedMessage ? (
                      <>
                        <div className="space-y-4">
                          <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.06]">
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.05] text-stone-300">
                                {selectedMessage.category}
                              </span>
                              <h3 className="text-lg font-semibold text-white pt-1">
                                {selectedMessage.subject}
                              </h3>
                              <p className="text-xs text-stone-400 font-mono">
                                From: {selectedMessage.senderName} ({selectedMessage.senderEmail}) •{" "}
                                {formatTimestamp(selectedMessage.createdAt)}
                              </p>
                            </div>
                          </div>

                          <div className="p-4 rounded-xl bg-black/40 border border-white/[0.06] text-xs text-stone-200 leading-relaxed whitespace-pre-wrap">
                            {selectedMessage.message}
                          </div>

                          {selectedMessage.replyText && (
                            <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-800/40 space-y-1.5 text-xs text-emerald-300">
                              <span className="font-semibold text-[11px] block uppercase tracking-wider text-emerald-400">
                                Previous Reply ({formatTimestamp(selectedMessage.repliedAt)}):
                              </span>
                              <p className="whitespace-pre-wrap">{selectedMessage.replyText}</p>
                            </div>
                          )}
                        </div>

                        <form
                          onSubmit={handleSendSupportReply}
                          className="space-y-3 pt-4 border-t border-white/[0.06]"
                        >
                          <span className="text-xs font-semibold text-stone-300 block">
                            Compose Official Dispatch:
                          </span>
                          <textarea
                            rows={3}
                            value={replyInput}
                            onChange={(e) => setReplyInput(e.target.value)}
                            placeholder="Draft response from hi@cxvre.com..."
                            className="w-full p-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:ring-1 focus:ring-white/20 resize-none"
                            required
                          />
                          <button
                            type="submit"
                            disabled={isSubmittingReply}
                            className="px-5 py-2.5 rounded-xl bg-[#C26D53] hover:bg-[#B05B42] text-white text-xs font-semibold transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
                          >
                            {isSubmittingReply ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>Send Official Response</span>
                          </button>
                        </form>
                      </>
                    ) : (
                      <div className="py-20 text-center text-xs text-stone-500">
                        Select a ticket from the left column to inspect and reply.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* AUDIT TRAIL */}
              {activeTab === "AUDIT" && (
                <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#F5F3EF] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-stone-400" />
                      <span>Tamper-Evident Security Audit Logs ({filteredAuditLogs.length})</span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={auditActionFilter}
                        onChange={(e) => setAuditActionFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-xl bg-[#1A1918] border border-white/10 text-xs text-stone-200 focus:outline-none"
                        aria-label="Filter audit logs by action type"
                      >
                        <option value="ALL">All Actions</option>
                        {distinctAuditActions.map((act) => (
                          <option key={act} value={act}>
                            {act}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleExportAuditLogs("csv", filteredAuditLogs)}
                        className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-stone-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportAuditLogs("json", filteredAuditLogs)}
                        className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-stone-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>JSON</span>
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-white/[0.06] text-xs">
                    {filteredAuditLogs.length === 0 ? (
                      <div className="py-8 text-center text-stone-500">
                        No matching audit logs found.
                      </div>
                    ) : (
                      filteredAuditLogs.map((log) => (
                        <div key={log.id} className="py-3 flex items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-stone-200">{log.action}</span>
                              <span className="text-stone-500">•</span>
                              <span className="text-stone-400 font-mono text-[11px]">
                                {log.target_id || log.targetId}
                              </span>
                            </div>
                            {log.details && (
                              <p className="text-stone-400 font-mono text-[11px]">{log.details}</p>
                            )}
                          </div>
                          <div className="text-right shrink-0 text-stone-500 font-mono text-[11px]">
                            <div>{log.actor_ip || log.actorIp}</div>
                            <div>{formatTimestamp(log.created_at || log.createdAt)}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* STAFF & ACCESS */}
              {activeTab === "STAFF" && (
                <div className="space-y-6">
                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4">
                    <h3 className="text-sm font-semibold text-[#F5F3EF] flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-purple-400" />
                      <span>Onboard Administrator or Moderator Staff</span>
                    </h3>

                    <form
                      onSubmit={handleCreateStaff}
                      className="grid grid-cols-1 sm:grid-cols-5 gap-3"
                    >
                      <input
                        type="text"
                        value={newStaffName}
                        onChange={(e) => setNewStaffName(e.target.value)}
                        placeholder="Staff Full Name..."
                        className="px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-stone-500 focus:outline-none"
                        required
                      />
                      <input
                        type="email"
                        value={newStaffEmail}
                        onChange={(e) => setNewStaffEmail(e.target.value)}
                        placeholder="official@cxvre.com..."
                        className="px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-stone-500 focus:outline-none"
                        required
                      />
                      <select
                        value={newStaffRole}
                        onChange={(e) => setNewStaffRole(e.target.value as AdminRole)}
                        className="px-3.5 py-2.5 rounded-xl bg-[#1A1918] border border-white/10 text-xs text-white focus:outline-none"
                      >
                        <option value="MODERATOR">MODERATOR</option>
                        <option value="OPS_LEAD">OPS_LEAD</option>
                        <option value="IT_SUPPORT">IT_SUPPORT</option>
                        <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                      </select>
                      <select
                        value={newStaffVisibilityMode}
                        onChange={(e) =>
                          setNewStaffVisibilityMode(e.target.value as AdminMenuVisibilityMode)
                        }
                        className="px-3.5 py-2.5 rounded-xl bg-[#1A1918] border border-white/10 text-xs text-white focus:outline-none"
                      >
                        <option value="GRAY_OUT">Gray-Out Locked Tabs</option>
                        <option value="HIDE">Hide Restricted Tabs</option>
                      </select>
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition cursor-pointer"
                      >
                        Generate Credentials
                      </button>
                    </form>

                    {createdStaffKey && (
                      <div className="p-4 rounded-xl bg-purple-950/40 border border-purple-800/40 space-y-2 text-xs">
                        <span className="font-semibold text-purple-200 block">
                          One-Time Access Key (Copy Immediately):
                        </span>
                        <div className="p-2.5 rounded-lg bg-black/60 font-mono text-purple-300 text-[11px] select-all flex items-center justify-between">
                          <span>{createdStaffKey}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(createdStaffKey);
                              alert("Access key copied!");
                            }}
                            className="text-white hover:underline text-[10px]"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4">
                    <h3 className="text-sm font-semibold text-[#F5F3EF]">Active Staff Directory</h3>
                    <div className="divide-y divide-white/[0.06] text-xs">
                      {staffList.length === 0 ? (
                        <div className="py-8 text-center text-stone-500">
                          No staff members enrolled yet.
                        </div>
                      ) : (
                        staffList.map((st) => (
                          <div key={st.id} className="py-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-white">{st.name}</span>
                                  <select
                                    value={st.role}
                                    onChange={(e) =>
                                      void handleUpdateStaffConfig(st.id, {
                                        role: e.target.value as AdminRole,
                                      })
                                    }
                                    className="px-2 py-0.5 rounded-lg bg-[#1A1918] border border-white/15 text-[10px] font-bold text-stone-200"
                                  >
                                    <option value="MODERATOR">MODERATOR</option>
                                    <option value="OPS_LEAD">OPS_LEAD</option>
                                    <option value="IT_SUPPORT">IT_SUPPORT</option>
                                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                                  </select>
                                  <select
                                    value={st.menuVisibilityMode}
                                    onChange={(e) =>
                                      void handleUpdateStaffConfig(st.id, {
                                        menuVisibilityMode: e.target
                                          .value as AdminMenuVisibilityMode,
                                      })
                                    }
                                    className="px-2 py-0.5 rounded-lg bg-[#1A1918] border border-white/15 text-[10px] font-mono text-stone-300"
                                  >
                                    <option value="GRAY_OUT">GRAY_OUT</option>
                                    <option value="HIDE">HIDE</option>
                                  </select>
                                  {st.totpEnabled && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-950/60 text-emerald-300 border border-emerald-800/40">
                                      2FA Enrolled
                                    </span>
                                  )}
                                  {!st.isActive && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-rose-950/60 text-rose-400">
                                      Suspended
                                    </span>
                                  )}
                                </div>
                                <p className="text-stone-400 font-mono text-[11px]">
                                  {st.email} • Key: {st.accessKeyPrefix} • Enrolled:{" "}
                                  {formatTimestamp(st.createdAt)}
                                </p>
                              </div>

                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStaff(st.id, st.isActive)}
                                  title={st.isActive ? "Suspend staff" : "Activate staff"}
                                  className="p-1.5 text-stone-400 hover:text-white cursor-pointer"
                                >
                                  {st.isActive ? (
                                    <ToggleRight className="w-5 h-5 text-emerald-400" />
                                  ) : (
                                    <ToggleLeft className="w-5 h-5 text-stone-600" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStaff(st.id)}
                                  title="Revoke access"
                                  className="p-1.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {/* Granular Per-Tab RBAC Checkboxes */}
                            <div className="flex flex-wrap gap-1.5 pl-1">
                              {ALL_PERMISSION_TABS.map((perm) => {
                                const checked = st.permissions.tabs.includes(perm.key);
                                return (
                                  <label
                                    key={perm.key}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] cursor-pointer border transition ${
                                      checked
                                        ? "bg-white/10 border-white/25 text-white"
                                        : "bg-black/30 border-white/5 text-stone-500"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => {
                                        const nextTabs = checked
                                          ? st.permissions.tabs.filter((t) => t !== perm.key)
                                          : [...st.permissions.tabs, perm.key];
                                        void handleUpdateStaffConfig(st.id, {
                                          permissions: {
                                            ...st.permissions,
                                            tabs: nextTabs,
                                          },
                                        });
                                      }}
                                      className="sr-only"
                                    />
                                    <span>{perm.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* IP Allowlist & Security Session Manager */}
                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#F5F3EF] flex items-center gap-2">
                          <Lock className="w-4 h-4 text-[#5B8266]" />
                          <span>IP Allowlist &amp; Security Session Manager</span>
                        </h3>
                        <p className="text-xs text-stone-400 mt-0.5">
                          Inspect trusted operator IPs, relabel dynamic sessions, or revoke compromised entries immediately.
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-stone-500">
                        Active IP: {clientIp}
                      </span>
                    </div>

                    <form onSubmit={handleAllowlistSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="text"
                        value={newAllowIp}
                        onChange={(e) => setNewAllowIp(e.target.value)}
                        placeholder={`IP address (default ${clientIp})`}
                        className="px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-stone-500 focus:outline-none font-mono"
                      />
                      <input
                        type="text"
                        value={newAllowLabel}
                        onChange={(e) => setNewAllowLabel(e.target.value)}
                        placeholder="Label (e.g. Ops Lead Fiber ISP)"
                        className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-stone-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-[#5B8266] hover:bg-[#4e7158] text-white font-semibold text-xs transition cursor-pointer"
                      >
                        Add / Relabel IP
                      </button>
                    </form>

                    <div className="divide-y divide-white/[0.06] text-xs">
                      {allowlistedIps.length === 0 ? (
                        <div className="py-6 text-center text-stone-500">
                          No IP entries found.
                        </div>
                      ) : (
                        allowlistedIps.map((entry) => (
                          <div
                            key={entry.ip}
                            className="py-3 flex items-center justify-between gap-4"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-semibold text-white">
                                  {entry.ip}
                                </span>
                                {entry.ip === clientIp && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/60 text-emerald-300 border border-emerald-800/40">
                                    Current Session
                                  </span>
                                )}
                              </div>
                              <p className="text-stone-400 text-[11px]">
                                {entry.label || "Authorized Session"} • Added{" "}
                                {formatTimestamp(entry.addedAt)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRevokeIp(entry.ip)}
                              className="px-3 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 text-[11px] font-semibold cursor-pointer shrink-0"
                            >
                              Revoke
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ADS & SPOTLIGHTS CONTROLS */}
              {activeTab === "ADS_SPOTLIGHTS" && (
                <div className="space-y-6">
                  {/* Global Readiness & Default City Cap */}
                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-[#F5F3EF] flex items-center gap-2">
                          <ArrowUpRight className="w-4 h-4 text-amber-400" />
                          <span>Sponsored Spotlights Controls</span>
                        </h3>
                        <p className="text-xs text-stone-400 mt-0.5">
                          Control global rollout readiness and maximum sponsored placement slots per city.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isSavingAds}
                        onClick={() =>
                          handleSaveAdGovernance({
                            adsEnabled: !adGovernance.adsEnabled,
                          })
                        }
                        className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition cursor-pointer shrink-0 ${
                          adGovernance.adsEnabled
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : "bg-white/[0.05] text-stone-300 border border-white/10 hover:bg-white/10"
                        }`}
                      >
                        {adGovernance.adsEnabled ? (
                          <ToggleRight className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <ToggleLeft className="w-4 h-4 text-stone-500" />
                        )}
                        <span>
                          {adGovernance.adsEnabled ? "Spotlights Live" : "Pre-Launch (Disabled)"}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2">
                        <label className="text-xs font-semibold text-stone-300 block">
                          Default Max Sponsored Slots per City
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={adGovernance.defaultCityCap}
                            onChange={(e) =>
                              setAdGovernance((prev) => ({
                                ...prev,
                                defaultCityCap: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                              }))
                            }
                            className="w-24 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white font-mono"
                          />
                          <button
                            type="button"
                            disabled={isSavingAds}
                            onClick={() =>
                              handleSaveAdGovernance({
                                defaultCityCap: adGovernance.defaultCityCap,
                              })
                            }
                            className="px-4 py-2 rounded-xl bg-[#F5F3EF] text-[#0F0F0E] text-xs font-semibold hover:bg-white transition cursor-pointer"
                          >
                            Save Default
                          </button>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2">
                        <label className="text-xs font-semibold text-stone-300 block">
                          Per-City Slot Cap Override
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="City (e.g. Makati)"
                            value={newCityCapName}
                            onChange={(e) => setNewCityCapName(e.target.value)}
                            className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder:text-stone-500"
                          />
                          <input
                            type="number"
                            min={0}
                            max={20}
                            value={newCityCapLimit}
                            onChange={(e) => setNewCityCapLimit(e.target.value)}
                            className="w-16 px-2.5 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white font-mono"
                          />
                          <button
                            type="button"
                            disabled={isSavingAds || !newCityCapName.trim()}
                            onClick={() => {
                              const cityKey = newCityCapName.trim();
                              if (!cityKey) return;
                              const nextCaps = {
                                ...adGovernance.cityCaps,
                                [cityKey]: Math.max(0, Math.min(20, Number(newCityCapLimit) || 0)),
                              };
                              setNewCityCapName("");
                              handleSaveAdGovernance({ cityCaps: nextCaps });
                            }}
                            className="px-3.5 py-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold hover:bg-amber-500/30 transition cursor-pointer"
                          >
                            Set
                          </button>
                        </div>
                      </div>
                    </div>

                    {Object.keys(adGovernance.cityCaps).length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {Object.entries(adGovernance.cityCaps).map(([cityName, cap]) => (
                          <div
                            key={cityName}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/10 text-xs text-stone-300"
                          >
                            <span>{cityName}:</span>
                            <span className="font-mono font-bold text-amber-400">{cap} slots</span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextCaps = { ...adGovernance.cityCaps };
                                delete nextCaps[cityName];
                                handleSaveAdGovernance({ cityCaps: nextCaps });
                              }}
                              className="text-stone-500 hover:text-rose-400 cursor-pointer"
                              aria-label={`Remove ${cityName} cap`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Early Access Opt-In Merchants */}
                  <div className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#F5F3EF]">
                        Early Access Opt-In Merchants ({earlyAccessMerchants.length})
                      </h3>
                      <button
                        type="button"
                        onClick={fetchAdGovernance}
                        className="text-xs text-stone-400 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {earlyAccessMerchants.length === 0 ? (
                      <p className="text-xs text-stone-500 py-4 text-center">
                        No merchants have opted into Sponsored Spotlights early access yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-white/[0.06]">
                        {earlyAccessMerchants.map((m) => (
                          <div
                            key={m.id}
                            className="py-3 flex items-center justify-between gap-4 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-white">{m.name}</div>
                              <div className="text-stone-400">
                                {m.category} • {m.city}, {m.province}
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/20">
                              {m.verificationStatus}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* POLICIES & LEGAL CMS */}
              {activeTab === "POLICIES" && (
                <div className="space-y-6">
                  <form
                    onSubmit={handlePublishPolicy}
                    className="rounded-2xl bg-[#141413] border border-white/[0.08] p-6 space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-[#F5F3EF] flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#C26D53]" />
                          <span>Live Policies &amp; Legal CMS</span>
                        </h3>
                        <p className="text-xs text-stone-400 mt-0.5">
                          Edit, bump Effective Date, and publish live updates to /legal/* pages stored in SQLite.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {(["privacy", "terms", "cookies", "safety"] as const).map((slug) => (
                          <button
                            key={slug}
                            type="button"
                            onClick={() => {
                              setPolicySlug(slug);
                              fetchPolicyForCms(slug);
                            }}
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold capitalize transition cursor-pointer ${
                              policySlug === slug
                                ? "bg-[#F5F3EF] text-[#0F0F0E]"
                                : "bg-white/[0.05] text-stone-400 hover:text-white"
                            }`}
                          >
                            {slug}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-stone-300">Document Title</label>
                        <input
                          type="text"
                          value={policyTitle}
                          onChange={(e) => setPolicyTitle(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-stone-300">Effective Date (Version Bump)</label>
                        <input
                          type="text"
                          value={policyEffectiveDate}
                          onChange={(e) => setPolicyEffectiveDate(e.target.value)}
                          placeholder="e.g. November 13, 2026"
                          className="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-stone-300">
                          Policy Sections ({policySections.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPolicySections((prev) => [
                              ...prev,
                              {
                                id: `section-${prev.length + 1}`,
                                title: "New Section",
                                body: "Enter policy text...",
                              },
                            ])
                          }
                          className="px-3 py-1 rounded-full bg-white/[0.06] hover:bg-white/10 text-xs font-semibold text-stone-200 cursor-pointer"
                        >
                          + Add Section
                        </button>
                      </div>

                      {policySections.map((sec, idx) => (
                        <div
                          key={`${sec.id}-${idx}`}
                          className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={sec.title}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPolicySections((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          title: val,
                                          id: val
                                            .toLowerCase()
                                            .replace(/[^a-z0-9]+/g, "-")
                                            .replace(/(^-|-$)/g, "") || item.id,
                                        }
                                      : item
                                  )
                                );
                              }}
                              placeholder="Section title..."
                              className="flex-1 px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white font-semibold"
                            />
                            {policySections.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPolicySections((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1.5 text-stone-500 hover:text-rose-400 cursor-pointer"
                                aria-label="Remove section"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <textarea
                            rows={3}
                            value={sec.body}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPolicySections((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, body: val } : item))
                              );
                            }}
                            className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-xs text-stone-200 leading-relaxed"
                          />
                        </div>
                      ))}
                    </div>

                    {policySaveMessage && (
                      <p className="text-xs text-emerald-400 font-medium">{policySaveMessage}</p>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isSavingPolicy}
                        className="px-5 py-2.5 rounded-full bg-[#F5F3EF] text-[#0F0F0E] hover:bg-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        {isSavingPolicy ? "Publishing..." : "Publish Live Policy"}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* SALESFORCE CASE WORK QUEUES & FEEDBACK / SHIFT ATTENDANCE */}
              {activeTab === "WORK_QUEUES" && (
                <CaseWorkDesk
                  refreshSignal={casesRefreshSignal}
                  onOpenCaseThread={(caseRecord) => {
                    setActiveCaseThread(caseRecord);
                    setCommsOpen(true);
                  }}
                />
              )}

              {/* RFC 6238 TOTP 2FA ENROLLMENT & BACKUP CODES */}
              {activeTab === "SECURITY_2FA" && <TotpSecurityPanel />}
              </SectionErrorBoundary>
            </div>

            {/* 4.3 Right-Side Split-Pane Record Inspector Panel */}
            {inspectedStore && (
              <aside className="w-full lg:w-[390px] xl:w-[420px] shrink-0 rounded-2xl bg-[#141413] border border-white/[0.12] p-5 space-y-5 self-start sticky top-20 shadow-2xl animate-in fade-in slide-in-from-right-4 duration-150">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.08]">
                  <div className="space-y-1 min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-stone-400 block">
                      Record Inspector • {inspectedStore.id}
                    </span>
                    <h3 className="text-base font-display font-bold text-white truncate">
                      {inspectedStore.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-semibold text-stone-300">
                        {inspectedStore.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          inspectedStore.verificationStatus === "VERIFIED"
                            ? "bg-emerald-950/60 text-emerald-300"
                            : inspectedStore.verificationStatus === "PENDING_REVIEW"
                            ? "bg-amber-950/60 text-amber-300"
                            : "bg-rose-950/60 text-rose-300"
                        }`}
                      >
                        {inspectedStore.verificationStatus}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectedStoreId(null)}
                    className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 text-stone-400 hover:text-white text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {/* Metadata & Contact */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-start gap-2 text-stone-300">
                    <MapPin className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-0.5" />
                    <div>
                      <div>{inspectedStore.address}</div>
                      <div className="text-[11px] font-mono text-stone-500">
                        {inspectedStore.city || "Philippines"}
                        {inspectedStore.province ? `, ${inspectedStore.province}` : ""} (
                        {inspectedStore.latitude.toFixed(5)}, {inspectedStore.longitude.toFixed(5)})
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-stone-300 font-mono text-[11px]">
                    <Mail className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                    <span>{inspectedStore.ownerEmail || inspectedStore.email}</span>
                  </div>

                  <div className="flex items-center gap-2 text-stone-300 font-mono text-[11px]">
                    <Phone className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                    <span>{inspectedStore.phone}</span>
                  </div>

                  {inspectedStore.verifiedDomain && (
                    <div className="flex items-center gap-2 text-emerald-400 font-mono text-[11px]">
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      <span>Domain: {inspectedStore.verifiedDomain}</span>
                    </div>
                  )}

                  {inspectedStore.merchantAccountId && (
                    <div className="flex items-center gap-2 text-stone-400 font-mono text-[11px]">
                      <Building2 className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                      <span>Umbrella Account: {inspectedStore.merchantAccountId}</span>
                    </div>
                  )}
                </div>

                {/* 1-Click OSINT Verification Launchers */}
                <div className="p-3.5 rounded-xl bg-black/40 border border-white/[0.06] space-y-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                    1-Click OSINT Verification Launchers
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openMapsPin(inspectedStore.mapsUrl)}
                      className="px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] font-medium text-stone-200 flex items-center justify-between cursor-pointer"
                    >
                      <span>Google Maps Pin</span>
                      <ArrowUpRight className="w-3 h-3 text-stone-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openOsintSearch(inspectedStore.name, inspectedStore.city)
                      }
                      className="px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] font-medium text-stone-200 flex items-center justify-between cursor-pointer"
                    >
                      <span>Google Business</span>
                      <ArrowUpRight className="w-3 h-3 text-stone-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openAppleMaps(
                          inspectedStore.latitude,
                          inspectedStore.longitude,
                          inspectedStore.name
                        )
                      }
                      className="px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] font-medium text-stone-200 flex items-center justify-between cursor-pointer"
                    >
                      <span>Apple Maps</span>
                      <ArrowUpRight className="w-3 h-3 text-stone-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openStreetView(
                          inspectedStore.latitude,
                          inspectedStore.longitude
                        )
                      }
                      className="px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] font-medium text-stone-200 flex items-center justify-between cursor-pointer"
                    >
                      <span>Street View</span>
                      <ArrowUpRight className="w-3 h-3 text-stone-400" />
                    </button>
                  </div>
                </div>

                {/* Directory Spotlight & Live Status Overrides */}
                <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block">
                    Directory Controls &amp; Content Overrides
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={loadingStoreId === inspectedStore.id}
                      onClick={() =>
                        handleStoreOverride(
                          inspectedStore.id,
                          { sponsoredEarlyAccess: !inspectedStore.sponsoredEarlyAccess },
                          inspectedStore.sponsoredEarlyAccess
                            ? `Removed Featured Spotlight for ${inspectedStore.name}.`
                            : `Enabled Featured Spotlight for ${inspectedStore.name}.`
                        )
                      }
                      className={`px-3 py-2 rounded-xl text-[11px] font-semibold border transition cursor-pointer disabled:opacity-50 ${
                        inspectedStore.sponsoredEarlyAccess
                          ? "bg-amber-950/60 text-amber-300 border-amber-700/50"
                          : "bg-white/[0.04] text-stone-200 border-white/10 hover:bg-white/[0.08]"
                      }`}
                    >
                      {inspectedStore.sponsoredEarlyAccess
                        ? "★ Spotlight Active (Click to Clear)"
                        : "☆ Promote to Featured Spotlight"}
                    </button>

                    <button
                      type="button"
                      disabled={loadingStoreId === inspectedStore.id}
                      onClick={() =>
                        handleStoreOverride(
                          inspectedStore.id,
                          {
                            liveSeatingStatus:
                              inspectedStore.liveSeatingStatus === "FULL"
                                ? "AVAILABLE"
                                : "FULL",
                            customSeatingNote:
                              inspectedStore.liveSeatingStatus === "FULL"
                                ? ""
                                : "Marked full by platform moderation",
                          },
                          inspectedStore.liveSeatingStatus === "FULL"
                            ? `Restored ${inspectedStore.name} live availability to AVAILABLE.`
                            : `Set ${inspectedStore.name} availability to FULL.`
                        )
                      }
                      className={`px-3 py-2 rounded-xl text-[11px] font-semibold border transition cursor-pointer disabled:opacity-50 ${
                        inspectedStore.liveSeatingStatus === "FULL"
                          ? "bg-red-950/60 text-red-300 border-red-700/50"
                          : "bg-white/[0.04] text-stone-200 border-white/10 hover:bg-white/[0.08]"
                      }`}
                    >
                      {inspectedStore.liveSeatingStatus === "FULL"
                        ? "Status: Marked Full (Restore)"
                        : "Set Availability to FULL"}
                    </button>

                    <button
                      type="button"
                      disabled={loadingStoreId === inspectedStore.id}
                      onClick={() =>
                        handleStoreOverride(
                          inspectedStore.id,
                          { clearPromos: true },
                          `Cleared active promotional codes for ${inspectedStore.name}.`
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-rose-950/40 text-stone-300 hover:text-rose-200 border border-white/10 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Clear Active Promo Codes
                    </button>

                    <button
                      type="button"
                      disabled={loadingStoreId === inspectedStore.id}
                      onClick={() =>
                        handleStoreOverride(
                          inspectedStore.id,
                          { clearVideoUrl: true },
                          `Cleared video highlight link for ${inspectedStore.name}.`
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-rose-950/40 text-stone-300 hover:text-rose-200 border border-white/10 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Clear Featured Video URL
                    </button>
                  </div>
                </div>

                {/* Reason-Enforced Action Bar */}
                <div className="space-y-3 pt-3 border-t border-white/[0.08]">
                  <label className="text-[11px] font-semibold text-stone-300 block">
                    Mandatory Audit Reason (Min. 5 chars) *
                  </label>
                  <textarea
                    rows={2}
                    value={inspectorReason}
                    onChange={(e) => setInspectorReason(e.target.value)}
                    placeholder="Enter OSINT verification notes or deactivation reason..."
                    className="w-full p-2.5 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-white/30"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {inspectedStore.verificationStatus !== "VERIFIED" && (
                      <button
                        type="button"
                        disabled={loadingStoreId === inspectedStore.id}
                        onClick={() => {
                          if (inspectorReason.trim().length >= 5) {
                            handleModerateStore(
                              inspectedStore.id,
                              "APPROVE",
                              inspectorReason.trim()
                            );
                          } else {
                            setConfirmReason("");
                            setConfirmModal({
                              storeId: inspectedStore.id,
                              storeName: inspectedStore.name,
                              action: "APPROVE",
                            });
                          }
                        }}
                        className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve &amp; Verify</span>
                      </button>
                    )}

                    {inspectedStore.verificationStatus !== "PENDING_REVIEW" && (
                      <button
                        type="button"
                        disabled={loadingStoreId === inspectedStore.id}
                        onClick={() => {
                          if (inspectorReason.trim().length >= 5) {
                            handleModerateStore(
                              inspectedStore.id,
                              "REVERT_PENDING",
                              inspectorReason.trim()
                            );
                          } else {
                            setConfirmReason("");
                            setConfirmModal({
                              storeId: inspectedStore.id,
                              storeName: inspectedStore.name,
                              action: "REVERT_PENDING",
                            });
                          }
                        }}
                        className="py-2 px-3 rounded-xl bg-amber-600/80 hover:bg-amber-600 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <span>Request Changes</span>
                      </button>
                    )}

                    {inspectedStore.verificationStatus !== "DEACTIVATED" && (
                      <button
                        type="button"
                        disabled={loadingStoreId === inspectedStore.id}
                        onClick={() => {
                          if (inspectorReason.trim().length >= 5) {
                            handleModerateStore(
                              inspectedStore.id,
                              "DEACTIVATE",
                              inspectorReason.trim()
                            );
                          } else {
                            setConfirmReason("");
                            setConfirmModal({
                              storeId: inspectedStore.id,
                              storeName: inspectedStore.name,
                              action: "DEACTIVATE",
                            });
                          }
                        }}
                        className="py-2 px-3 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <span>Deactivate</span>
                      </button>
                    )}
                  </div>
                </div>
              </aside>
            )}
          </div>

          {/* Minimal 1-Line Enterprise Admin Footer */}
          <footer className="mt-auto px-6 py-3 border-t border-white/[0.08] bg-[#121211] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-mono text-stone-500">
            <span>
              CXVRE Compliance &amp; Policy Engine • RA 11967 Safe Harbor • RA 10173 Zero-PII Architecture
            </span>
            <span>Session IP: {clientIp}</span>
          </footer>
        </div>
      </div>

      {/* Action Confirmation Modal with Required Audit Reason Prompt */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setConfirmModal(null)}
        >
          <div
            className="w-full max-w-md p-6 rounded-3xl bg-[#141413] border border-white/10 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="font-display font-semibold text-sm text-white flex items-center gap-2">
                <AlertTriangle
                  className={`w-4 h-4 ${
                    confirmModal.action === "APPROVE"
                      ? "text-emerald-400"
                      : confirmModal.action === "DEACTIVATE"
                      ? "text-rose-400"
                      : "text-amber-400"
                  }`}
                />
                <span>
                  {confirmModal.action === "APPROVE"
                    ? "Verify Establishment"
                    : confirmModal.action === "DEACTIVATE"
                    ? "Deactivate Establishment"
                    : "Request Changes / Revert to Review"}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="text-stone-400 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1 text-xs">
              <span className="text-stone-400 block">Target Place:</span>
              <p className="text-sm font-semibold text-white">{confirmModal.storeName}</p>
              <p className="font-mono text-[11px] text-stone-500">{confirmModal.storeId}</p>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="text-stone-300 font-medium block">
                Required Audit Reason (Min. 5 characters) *
              </label>
              <textarea
                rows={3}
                required
                value={confirmReason}
                onChange={(e) => setConfirmReason(e.target.value)}
                placeholder={
                  confirmModal.action === "APPROVE"
                    ? "e.g. Verified physical presence, matching Street View storefront, valid tax registration."
                    : confirmModal.action === "DEACTIVATE"
                    ? "e.g. Establishment permanently closed per landlord notice; duplicate listing."
                    : "e.g. Additional physical verification documentation requested."
                }
                className="w-full bg-white/[0.04] border border-white/10 rounded-2xl p-3 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-white/30"
              />
              <p className="text-[10px] text-stone-500 leading-relaxed">
                This reason will be immutably recorded in SQLite audit telemetry.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-full btn-stone text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  confirmReason.trim().length < 5 || loadingStoreId === confirmModal.storeId
                }
                onClick={() =>
                  handleModerateStore(
                    confirmModal.storeId,
                    confirmModal.action,
                    confirmReason.trim()
                  )
                }
                className={`px-5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-sm transition disabled:opacity-40 cursor-pointer ${
                  confirmModal.action === "APPROVE"
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                    : confirmModal.action === "DEACTIVATE"
                    ? "bg-rose-600 hover:bg-rose-500 text-white"
                    : "bg-amber-600 hover:bg-amber-500 text-white"
                }`}
              >
                {loadingStoreId === confirmModal.storeId ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <span>Confirm &amp; Apply</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teams-Style Internal Ops & Incident Chat Drawer */}
      <TeamCommsDrawer
        open={commsOpen}
        onClose={() => setCommsOpen(false)}
        staffMembers={staffList}
        currentActorRole={actorContext.actorRole}
        isOwner={actorContext.isOwner}
        activeCaseThread={activeCaseThread}
        onClearCaseThread={() => setActiveCaseThread(null)}
      />
    </div>
  );
}
