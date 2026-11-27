/**
 * Centralized CXVRE Structured Error Code Registry
 *
 * Maps internal network, authentication, payload, encryption, and runtime
 * interruptions into traceable CXV-XXX-NNN reference codes without exposing
 * stack traces or sensitive diagnostics in the UI.
 */

export type CxvErrorCode =
  | "CXV-NET-101"
  | "CXV-AUTH-201"
  | "CXV-DATA-301"
  | "CXV-E2EE-401"
  | "CXV-UI-402"
  | "CXV-SYS-500";

export interface CxvErrorDefinition {
  code: CxvErrorCode;
  titleEn: string;
  titleFil: string;
  messageEn: string;
  messageFil: string;
  retryable: boolean;
}

export const CXV_ERROR_REGISTRY: Record<CxvErrorCode, CxvErrorDefinition> = {
  "CXV-NET-101": {
    code: "CXV-NET-101",
    titleEn: "Connection temporarily interrupted",
    titleFil: "Naputol pansamantala ang koneksyon",
    messageEn:
      "We could not reach the service in time. Please check your connection and try again.",
    messageFil:
      "Hindi makakonekta sa serbisyo sa ngayon. Paki-check ang iyong internet at subukan ulit.",
    retryable: true,
  },
  "CXV-AUTH-201": {
    code: "CXV-AUTH-201",
    titleEn: "Session needs verification",
    titleFil: "Kailangang mag-sign in ulit",
    messageEn:
      "Your session has expired or needs fresh authorization before continuing.",
    messageFil:
      "Nag-expire na ang iyong session o kailangan ng panibagong pag-verify bago magpatuloy.",
    retryable: false,
  },
  "CXV-DATA-301": {
    code: "CXV-DATA-301",
    titleEn: "Invalid request details",
    titleFil: "May kulang o hindi wastong detalye",
    messageEn:
      "Some submitted store or reservation details could not be validated. Please review and try again.",
    messageFil:
      "Hindi ma-verify ang ilang impormasyon sa listing o booking. Pakisuri at subukan ulit.",
    retryable: true,
  },
  "CXV-E2EE-401": {
    code: "CXV-E2EE-401",
    titleEn: "Local decryption key mismatch",
    titleFil: "Hindi tumugma ang encryption key",
    messageEn:
      "We could not unlock this private reservation on your device. Verify your passphrase or reference code.",
    messageFil:
      "Hindi mabuksan ang pribadong reservation gamit ang key sa device mo. Pakisuri ang passphrase o reference code.",
    retryable: true,
  },
  "CXV-UI-402": {
    code: "CXV-UI-402",
    titleEn: "Something interrupted this page",
    titleFil: "May sandaling aberya sa page na ito",
    messageEn:
      "This view ran into a brief display issue. Your saved data and privacy remain protected.",
    messageFil:
      "Nagkaroon ng sandaling aberya sa pagbukas ng page. Ligtas at protektado pa rin ang iyong data.",
    retryable: true,
  },
  "CXV-SYS-500": {
    code: "CXV-SYS-500",
    titleEn: "Temporary service interruption",
    titleFil: "May pansamantalang aberya sa sistema",
    messageEn:
      "Something unexpected interrupted this request. Please try again in a moment or return home.",
    messageFil:
      "Nagkaroon ng pansamantalang aberya. Subukan ulit pagkalipas ng ilang sandali o bumalik sa home page.",
    retryable: true,
  },
};

function extractErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string") return msg;
  }
  return "";
}

function extractHttpStatus(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "status" in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === "number") return status;
  }
  return undefined;
}

/**
 * Classifies an internal runtime, fetch, auth, validation, or crypto error
 * into a structured CXV-XXX-NNN reference code.
 */
export function mapErrorToCxvCode(
  err: unknown,
  fallback: CxvErrorCode = "CXV-SYS-500"
): CxvErrorDefinition {
  const raw = extractErrorMessage(err).toLowerCase();
  const status = extractHttpStatus(err);

  if (
    status === 401 ||
    status === 403 ||
    raw.includes("unauthorized") ||
    raw.includes("session expired") ||
    raw.includes("forbidden") ||
    raw.includes("auth") ||
    raw.includes("csrf")
  ) {
    return CXV_ERROR_REGISTRY["CXV-AUTH-201"];
  }

  if (
    raw.includes("decrypt") ||
    raw.includes("unwrap") ||
    raw.includes("passphrase") ||
    raw.includes("operationerror") ||
    raw.includes("cipher") ||
    raw.includes("aes-gcm") ||
    raw.includes("rsa-oaep") ||
    raw.includes("e2ee")
  ) {
    return CXV_ERROR_REGISTRY["CXV-E2EE-401"];
  }

  if (
    status === 408 ||
    status === 504 ||
    raw.includes("network") ||
    raw.includes("fetch") ||
    raw.includes("timeout") ||
    raw.includes("timed out") ||
    raw.includes("econn") ||
    raw.includes("offline") ||
    raw.includes("abort")
  ) {
    return CXV_ERROR_REGISTRY["CXV-NET-101"];
  }

  if (
    status === 400 ||
    status === 404 ||
    status === 422 ||
    raw.includes("invalid") ||
    raw.includes("validation") ||
    raw.includes("zod") ||
    raw.includes("payload") ||
    raw.includes("required")
  ) {
    return CXV_ERROR_REGISTRY["CXV-DATA-301"];
  }

  if (
    raw.includes("hydrat") ||
    raw.includes("render") ||
    raw.includes("chunk") ||
    raw.includes("cannot read propert")
  ) {
    return CXV_ERROR_REGISTRY["CXV-UI-402"];
  }

  return CXV_ERROR_REGISTRY[fallback];
}

export interface FormattedReferenceError {
  code: CxvErrorCode;
  title: string;
  message: string;
  displayText: string;
  retryable: boolean;
}

/**
 * Formats an error cleanly for user-facing banners and logs the full diagnostic
 * server/console-side under the structured CXV reference tag.
 */
export function formatReferenceError(
  err: unknown,
  options?: {
    fallback?: CxvErrorCode;
    locale?: "en" | "fil";
    context?: string;
    silentLog?: boolean;
  }
): FormattedReferenceError {
  const def = mapErrorToCxvCode(err, options?.fallback ?? "CXV-SYS-500");
  const isFil = options?.locale === "fil";
  const title = isFil ? def.titleFil : def.titleEn;
  const message = isFil ? def.messageFil : def.messageEn;

  if (!options?.silentLog) {
    const scope = options?.context ? `[${options.context}]` : "[CXVRE]";
    console.warn(`${scope} [${def.code}]`, extractErrorMessage(err) || title);
  }

  return {
    code: def.code,
    title,
    message,
    displayText: `${message} (Ref: ${def.code})`,
    retryable: def.retryable,
  };
}

