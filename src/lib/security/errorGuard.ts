/**
 * Anti-Flood Error Guard & Circuit Breaker Engine
 * Protects CXVRE from cascading exceptions and logs internal moderation alerts
 */

interface ErrorRecord {
  timestamp: number;
  message: string;
  digest?: string;
  path?: string;
}

class ErrorGuardEngine {
  private static instance: ErrorGuardEngine;
  private recentErrors: ErrorRecord[] = [];
  private surgeThreshold = 30; // 30 errors in 60s
  private windowMs = 60 * 1000;
  private isSurgeActive = false;

  public static getInstance(): ErrorGuardEngine {
    if (!ErrorGuardEngine.instance) {
      ErrorGuardEngine.instance = new ErrorGuardEngine();
    }
    return ErrorGuardEngine.instance;
  }

  public recordError(error: Error | string, path?: string, digest?: string): { isSurge: boolean; count: number } {
    const now = Date.now();
    const message = typeof error === "string" ? error : error.message || "Unknown error";

    // Clean old errors
    this.recentErrors = this.recentErrors.filter((e) => now - e.timestamp < this.windowMs);
    this.recentErrors.push({ timestamp: now, message, digest, path });

    const count = this.recentErrors.length;
    const wasSurge = this.isSurgeActive;
    this.isSurgeActive = count >= this.surgeThreshold;

    if (this.isSurgeActive && !wasSurge) {
      this.triggerStealthAdminAlert(count, message);
    }

    return { isSurge: this.isSurgeActive, count };
  }

  private triggerStealthAdminAlert(errorCount: number, sampleMessage: string) {
    try {
      // Lazy load DB manager to prevent Edge runtime crashes
      if (typeof window === "undefined") {
        const { dbManager } = require("@/lib/db");
        dbManager.recordAuditLog(
          "ERROR_FLOOD_SURGE_ALERT",
          "SYSTEM_CIRCUIT_BREAKER",
          "127.0.0.1",
          JSON.stringify({
            recentErrorCount: errorCount,
            sample: sampleMessage.slice(0, 150),
            triggeredAt: new Date().toISOString(),
          })
        );
      }
    } catch {
      // ignore
    }
  }

  public getStatus() {
    return {
      isSurgeActive: this.isSurgeActive,
      errorCountLastMinute: this.recentErrors.length,
    };
  }
}

export const errorGuard = ErrorGuardEngine.getInstance();

