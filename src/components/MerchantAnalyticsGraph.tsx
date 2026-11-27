"use client";

import React, { useState, useMemo } from "react";
import {
  TrendingUp,
  BarChart3,
  Clock,
  PieChart,
  Users,
  CheckCircle2,
  Calendar,
} from "lucide-react";

export interface AnalyticsReservationPoint {
  id: string;
  status: string;
  verificationStep?: string;
  partySize?: number;
  createdAt: number;
}

interface MerchantAnalyticsGraphProps {
  realAppointments?: AnalyticsReservationPoint[];
  storeName?: string;
}

export function MerchantAnalyticsGraph({
  realAppointments = [],
  storeName = "Store",
}: MerchantAnalyticsGraphProps) {
  const [timeframe, setTimeframe] = useState<"24h" | "7d" | "30d">("7d");
  const [viewMode, setViewMode] = useState<"trend" | "hourly" | "status">("trend");
  const [useDemoTelemetry, setUseDemoTelemetry] = useState<boolean>(() => realAppointments.length < 5);

  // Generate deterministic rich demo points if demo telemetry is enabled
  const demoPoints: AnalyticsReservationPoint[] = useMemo(() => {
    const points: AnalyticsReservationPoint[] = [];
    const now = Date.now();
    const count = 48;
    const statuses = ["COMPLETED", "COMPLETED", "COMPLETED", "CONFIRMED", "SEATED", "CANCELLED"];
    const steps = ["COMPLETED", "SEATED", "CODE_VERIFIED", "ARRIVED"];

    for (let i = 0; i < count; i++) {
      const hoursAgo = Math.floor(Math.random() * (timeframe === "24h" ? 24 : timeframe === "7d" ? 168 : 720));
      points.push({
        id: `demo_${i}`,
        status: statuses[i % statuses.length],
        verificationStep: steps[i % steps.length],
        partySize: (i % 4) + 1,
        createdAt: now - hoursAgo * 3600 * 1000,
      });
    }
    return points;
  }, [timeframe]);

  const activePoints = useDemoTelemetry ? demoPoints : realAppointments;

  // Filter points according to timeframe
  const filteredPoints = useMemo(() => {
    const now = Date.now();
    const maxAgeMs =
      timeframe === "24h"
        ? 24 * 3600 * 1000
        : timeframe === "7d"
        ? 7 * 24 * 3600 * 1000
        : 30 * 24 * 3600 * 1000;
    return activePoints.filter((p) => now - p.createdAt <= maxAgeMs);
  }, [activePoints, timeframe]);

  // Aggregate Key Metrics
  const totalCount = filteredPoints.length;
  const completedOrSeated = filteredPoints.filter((p) => p.status === "COMPLETED" || p.verificationStep === "SEATED" || p.verificationStep === "COMPLETED").length;
  const seatedRate = totalCount > 0 ? Math.round((completedOrSeated / totalCount) * 100) : 0;
  const totalGuests = filteredPoints.reduce((acc, p) => acc + (p.partySize || 1), 0);

  // Hourly Buckets (00 to 23)
  const hourlyData = useMemo(() => {
    const hours = Array(24).fill(0);
    filteredPoints.forEach((p) => {
      const h = new Date(p.createdAt).getHours();
      hours[h]++;
    });
    return hours;
  }, [filteredPoints]);

  const maxHourly = Math.max(...hourlyData, 1);

  // Status Breakdown
  const statusCounts = useMemo(() => {
    const map: Record<string, number> = {
      COMPLETED: 0,
      SEATED: 0,
      CONFIRMED: 0,
      ARRIVED: 0,
      CANCELLED: 0,
    };
    filteredPoints.forEach((p) => {
      if (p.status === "CANCELLED") map.CANCELLED++;
      else if (p.verificationStep === "COMPLETED" || p.status === "COMPLETED") map.COMPLETED++;
      else if (p.verificationStep === "SEATED") map.SEATED++;
      else if (p.verificationStep === "CODE_VERIFIED") map.CONFIRMED++;
      else map.ARRIVED++;
    });
    return map;
  }, [filteredPoints]);

  // Daily Trend Data (for 7d or 30d) or 4-hour buckets for 24h
  const trendBuckets = useMemo(() => {
    const bucketCount = timeframe === "24h" ? 6 : timeframe === "7d" ? 7 : 15;
    const buckets = Array(bucketCount).fill(0);
    const now = Date.now();
    const windowMs =
      timeframe === "24h"
        ? 24 * 3600 * 1000
        : timeframe === "7d"
        ? 7 * 24 * 3600 * 1000
        : 30 * 24 * 3600 * 1000;
    const bucketDuration = windowMs / bucketCount;

    filteredPoints.forEach((p) => {
      const age = now - p.createdAt;
      if (age >= 0 && age < windowMs) {
        const bucketIndex = bucketCount - 1 - Math.floor(age / bucketDuration);
        if (bucketIndex >= 0 && bucketIndex < bucketCount) {
          buckets[bucketIndex]++;
        }
      }
    });

    return buckets;
  }, [filteredPoints, timeframe]);

  const maxTrend = Math.max(...trendBuckets, 1);

  // Generate SVG path for trend area
  const svgWidth = 500;
  const svgHeight = 160;
  const paddingX = 15;
  const paddingY = 20;

  const pointsString = useMemo(() => {
    if (trendBuckets.length === 0) return "";
    const usableWidth = svgWidth - paddingX * 2;
    const usableHeight = svgHeight - paddingY * 2;
    const step = usableWidth / (trendBuckets.length - 1);

    return trendBuckets
      .map((val, idx) => {
        const x = paddingX + idx * step;
        const y = svgHeight - paddingY - (val / maxTrend) * usableHeight;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [trendBuckets, maxTrend]);

  return (
    <div className="bento-card-static p-6 sm:p-8 space-y-6">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#C26D53]" />
            <h2 className="text-base sm:text-lg font-display font-semibold text-stone-900 dark:text-white">
              Reservations & Foot-Traffic Analytics
            </h2>
            {useDemoTelemetry && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                Demo Feed
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            Real-time reservation volume and guest throughput for {storeName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Timeframe Pills */}
          <div className="flex bg-stone-100 dark:bg-white/[0.04] p-1 rounded-full border border-stone-200 dark:border-white/10 text-xs">
            {(["24h", "7d", "30d"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTimeframe(t)}
                className={`px-3 py-1 rounded-full font-semibold transition ${
                  timeframe === t
                    ? "bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs"
                    : "text-stone-500 hover:text-stone-900 dark:hover:text-white"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* View Modes */}
          <div className="flex bg-stone-100 dark:bg-white/[0.04] p-1 rounded-full border border-stone-200 dark:border-white/10 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("trend")}
              className={`p-1.5 rounded-full transition ${
                viewMode === "trend"
                  ? "bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs"
                  : "text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
              }`}
              title="Trend Chart"
            >
              <TrendingUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("hourly")}
              className={`p-1.5 rounded-full transition ${
                viewMode === "hourly"
                  ? "bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs"
                  : "text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
              }`}
              title="Hourly Volume"
            >
              <BarChart3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("status")}
              className={`p-1.5 rounded-full transition ${
                viewMode === "status"
                  ? "bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs"
                  : "text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
              }`}
              title="Status Breakdown"
            >
              <PieChart className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Toggle Demo vs Real Telemetry */}
          {realAppointments.length < 10 && (
            <button
              type="button"
              onClick={() => setUseDemoTelemetry(!useDemoTelemetry)}
              className="text-[11px] font-semibold text-stone-500 hover:text-[#C26D53] underline ml-1"
            >
              {useDemoTelemetry ? "Show Live Desk Feed" : "Preview Sample Data"}
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-stone-500">
            <Calendar className="w-3.5 h-3.5 text-[#C26D53]" />
            <span>Total Bookings</span>
          </div>
          <p className="text-2xl font-display font-bold text-stone-900 dark:text-white">
            {totalCount}
          </p>
          <span className="text-[10px] text-stone-400">Past {timeframe}</span>
        </div>

        <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-stone-500">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#5B8266]" />
            <span>Seated Rate</span>
          </div>
          <p className="text-2xl font-display font-bold text-stone-900 dark:text-white">
            {seatedRate}%
          </p>
          <span className="text-[10px] text-stone-400">Turnout efficiency</span>
        </div>

        <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-stone-500">
            <Users className="w-3.5 h-3.5 text-amber-500" />
            <span>Est. Guests</span>
          </div>
          <p className="text-2xl font-display font-bold text-stone-900 dark:text-white">
            {totalGuests}
          </p>
          <span className="text-[10px] text-stone-400">Total party size sum</span>
        </div>

        <div className="p-4 rounded-2xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-stone-500">
            <Clock className="w-3.5 h-3.5 text-blue-500" />
            <span>Verification</span>
          </div>
          <p className="text-2xl font-display font-bold text-stone-900 dark:text-white">
            &lt; 30s
          </p>
          <span className="text-[10px] text-stone-400">Average desk check-in</span>
        </div>
      </div>

      {/* Main Chart Area */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#121110] border border-stone-200 dark:border-white/10">
        {viewMode === "trend" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Timeline Booking Flow</span>
              <span>Peak: {maxTrend} / interval</span>
            </div>

            <div className="relative w-full h-44 overflow-hidden">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-full overflow-visible"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#C26D53" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#C26D53" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Filled Area */}
                {pointsString && (
                  <>
                    <polygon
                      points={`${paddingX},${svgHeight - paddingY} ${pointsString} ${
                        svgWidth - paddingX
                      },${svgHeight - paddingY}`}
                      fill="url(#areaGradient)"
                    />
                    <polyline
                      points={pointsString}
                      fill="none"
                      stroke="#C26D53"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}
              </svg>
            </div>
          </div>
        )}

        {viewMode === "hourly" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Peak Hours Throughput (00:00 - 23:00)</span>
              <span>Busiest: {maxHourly} guests/hour</span>
            </div>

            <div className="flex items-end gap-1.5 h-40 pt-4">
              {hourlyData.map((val, h) => {
                const heightPct = Math.max(8, Math.round((val / maxHourly) * 100));
                const isPrimeTime = h >= 11 && h <= 14 || h >= 17 && h <= 21;
                return (
                  <div
                    key={h}
                    className="flex-1 flex flex-col items-center justify-end h-full group relative"
                  >
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-md transition-all duration-300 ${
                        isPrimeTime
                          ? "bg-[#C26D53] hover:bg-[#A95A42]"
                          : "bg-stone-300 dark:bg-stone-700 hover:bg-stone-400"
                      }`}
                    />
                    <span className="text-[9px] text-stone-400 mt-1 scale-90">
                      {h % 3 === 0 ? `${h}h` : ""}
                    </span>

                    {/* Hover tooltip */}
                    <div className="absolute -top-7 px-1.5 py-0.5 rounded bg-black text-white text-[10px] font-mono opacity-0 group-hover:opacity-100 transition pointer-events-none z-10 whitespace-nowrap">
                      {h}:00 - {val}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {viewMode === "status" && (
          <div className="space-y-4">
            <div className="text-xs text-stone-500">Reception Desk Status Breakdown</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: "Arrived", count: statusCounts.ARRIVED, color: "bg-blue-500", text: "text-blue-500" },
                { label: "Code Verified", count: statusCounts.CONFIRMED, color: "bg-amber-500", text: "text-amber-500" },
                { label: "Seated", count: statusCounts.SEATED, color: "bg-[#5B8266]", text: "text-[#5B8266]" },
                { label: "Completed", count: statusCounts.COMPLETED, color: "bg-stone-500", text: "text-stone-500" },
                { label: "Cancelled", count: statusCounts.CANCELLED, color: "bg-rose-500", text: "text-rose-500" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3.5 rounded-xl bg-stone-50 dark:bg-white/[0.02] border border-stone-200 dark:border-white/10 space-y-1"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${item.color}`} />
                    <span className="text-xs text-stone-600 dark:text-stone-400">{item.label}</span>
                  </div>
                  <p className="text-xl font-display font-bold text-stone-900 dark:text-white">
                    {item.count}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

