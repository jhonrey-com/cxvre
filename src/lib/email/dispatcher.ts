/**
 * CXVRE Autonomous Email Dispatcher
 * Ready-to-wire email service for reservation confirmations, rescheduling, and status updates.
 * In local/dev environments without external SMTP credentials, logs safely without external calls.
 */

export interface ReservationEmailDetails {
  to: string;
  customerName?: string;
  storeName: string;
  referenceCode: string;
  requestedDate: string;
  requestedTime: string;
  partySize: number;
  address?: string;
  notes?: string;
  manageUrl?: string;
}

export interface StatusUpdateEmailDetails {
  to: string;
  customerName?: string;
  storeName: string;
  referenceCode: string;
  status: "CONFIRMED" | "RESCHEDULED" | "CANCELLED" | "COMPLETED";
  rescheduledDate?: string;
  rescheduledTime?: string;
  merchantNotes?: string;
  manageUrl?: string;
}

export interface EmailDispatchResult {
  success: boolean;
  messageId: string;
  simulated: boolean;
  error?: string;
}

export class EmailDispatcher {
  private static instance: EmailDispatcher | null = null;

  public static getInstance(): EmailDispatcher {
    if (!EmailDispatcher.instance) {
      EmailDispatcher.instance = new EmailDispatcher();
    }
    return EmailDispatcher.instance;
  }

  public async sendReservationConfirmation(
    details: ReservationEmailDetails
  ): Promise<EmailDispatchResult> {
    const subject = `Reservation Confirmed at ${details.storeName} [Ref: ${details.referenceCode}]`;
    const manageLink = details.manageUrl || `https://cxvre.com/?ref=${encodeURIComponent(details.referenceCode)}`;

    const text = `
Hello ${details.customerName || "there"},

Your reservation at ${details.storeName} has been received.

Reservation Details:
- Reference Code: ${details.referenceCode}
- Date: ${details.requestedDate}
- Time: ${details.requestedTime}
- Party Size: ${details.partySize} Guest(s)
${details.address ? `- Address: ${details.address}\n` : ""}
${details.notes ? `- Special Requests: ${details.notes}\n` : ""}

You can view, adjust, or cancel your booking at any time:
${manageLink}

Thank you for choosing ${details.storeName} via CXVRE.
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #FAF8F5; color: #1C1917; margin: 0; padding: 24px; }
    .card { max-width: 540px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #E6E4DD; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }
    .brand { font-size: 13px; font-weight: 700; letter-spacing: 0.1em; color: #78716C; text-transform: uppercase; margin-bottom: 8px; }
    .title { font-size: 22px; font-weight: 700; margin: 0 0 16px 0; color: #1C1917; }
    .ref-badge { display: inline-block; background: #F5F4F0; color: #1C1917; font-family: monospace; font-size: 13px; padding: 4px 10px; border-radius: 6px; margin-bottom: 20px; }
    .details { background: #FAF9F6; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px; }
    .row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 14px; border-bottom: 1px dashed #E6E4DD; }
    .row:last-child { border-bottom: none; }
    .label { color: #78716C; }
    .val { font-weight: 600; color: #1C1917; }
    .btn { display: inline-block; background: #1C1917; color: #ffffff !important; text-decoration: none; padding: 12px 24px; border-radius: 9999px; font-size: 14px; font-weight: 600; text-align: center; }
    .footer { font-size: 12px; color: #A8A29E; text-align: center; margin-top: 32px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">CXVRE Direct Reservation</div>
    <h1 class="title">Reservation at ${escapeHtml(details.storeName)}</h1>
    <div class="ref-badge">Ref: ${escapeHtml(details.referenceCode)}</div>

    <div class="details">
      <div class="row"><span class="label">Date:</span><span class="val">${escapeHtml(details.requestedDate)}</span></div>
      <div class="row"><span class="label">Time:</span><span class="val">${escapeHtml(details.requestedTime)}</span></div>
      <div class="row"><span class="label">Party Size:</span><span class="val">${details.partySize} Guest(s)</span></div>
      ${details.address ? `<div class="row"><span class="label">Location:</span><span class="val">${escapeHtml(details.address)}</span></div>` : ""}
    </div>

    <div style="text-align: center; margin: 24px 0;">
      <a href="${manageLink}" class="btn">View & Manage Reservation</a>
    </div>

    <div class="footer">
      Private direct reservation sent via CXVRE.<br>
      No account required.
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.dispatch(details.to, subject, text, html);
  }

  public async sendStatusUpdate(
    details: StatusUpdateEmailDetails
  ): Promise<EmailDispatchResult> {
    const statusLabel =
      details.status === "CONFIRMED"
        ? "Confirmed"
        : details.status === "RESCHEDULED"
        ? "Rescheduled"
        : details.status === "CANCELLED"
        ? "Cancelled"
        : "Completed";

    const subject = `Update: Reservation ${statusLabel} at ${details.storeName} [${details.referenceCode}]`;
    const manageLink = details.manageUrl || `https://cxvre.com/?ref=${encodeURIComponent(details.referenceCode)}`;

    const text = `
Hello ${details.customerName || "there"},

Your reservation at ${details.storeName} has been updated to: ${statusLabel}.

Reference: ${details.referenceCode}
${details.rescheduledDate ? `New Date: ${details.rescheduledDate}\n` : ""}
${details.rescheduledTime ? `New Time: ${details.rescheduledTime}\n` : ""}
${details.merchantNotes ? `Note from Store: ${details.merchantNotes}\n` : ""}

Check status or manage your booking:
${manageLink}

Thank you,
${details.storeName}
    `.trim();

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #FAF8F5; color: #1C1917; margin: 0; padding: 24px; }
    .card { max-width: 540px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #E6E4DD; padding: 32px; }
    .title { font-size: 20px; font-weight: 700; color: #1C1917; margin-bottom: 12px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 13px; font-weight: 600; margin-bottom: 16px; }
    .badge-confirmed { background: #ECFDF5; color: #065F46; }
    .badge-rescheduled { background: #FEF3C7; color: #92400E; }
    .badge-cancelled { background: #FEE2E2; color: #991B1B; }
    .btn { display: inline-block; background: #1C1917; color: #ffffff !important; text-decoration: none; padding: 12px 24px; border-radius: 9999px; font-size: 14px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1 class="title">${escapeHtml(details.storeName)}</h1>
    <div class="badge badge-${details.status.toLowerCase()}">${statusLabel}</div>
    <p>Your reservation (Ref: <code>${escapeHtml(details.referenceCode)}</code>) status has been updated.</p>

    ${details.rescheduledDate ? `<p><strong>New Date & Time:</strong> ${escapeHtml(details.rescheduledDate)} at ${escapeHtml(details.rescheduledTime || "")}</p>` : ""}
    ${details.merchantNotes ? `<p><strong>Store Message:</strong> ${escapeHtml(details.merchantNotes)}</p>` : ""}

    <div style="margin: 24px 0;">
      <a href="${manageLink}" class="btn">View Details</a>
    </div>
  </div>
</body>
</html>
    `.trim();

    return this.dispatch(details.to, subject, text, html);
  }

  private async dispatch(
    to: string,
    subject: string,
    text: string,
    html: string
  ): Promise<EmailDispatchResult> {
    const resendApiKey = process.env.RESEND_API_KEY;
    const sendgridApiKey = process.env.SENDGRID_API_KEY;

    if (resendApiKey) {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || "CXVRE Bookings <reservations@cxvre.com>",
            to,
            subject,
            text,
            html,
          }),
        });
        if (response.ok) {
          const data = (await response.json()) as { id?: string };
          return { success: true, messageId: data.id || `resend_${Date.now()}`, simulated: false };
        }
      } catch (err) {
        console.warn("[EmailDispatcher] Resend error:", err);
      }
    }

    if (sendgridApiKey) {
      try {
        const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${sendgridApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: to }] }],
            from: { email: process.env.EMAIL_FROM || "reservations@cxvre.com", name: "CXVRE Bookings" },
            subject,
            content: [
              { type: "text/plain", value: text },
              { type: "text/html", value: html },
            ],
          }),
        });
        if (response.ok) {
          return { success: true, messageId: `sg_${Date.now()}`, simulated: false };
        }
      } catch (err) {
        console.warn("[EmailDispatcher] SendGrid error:", err);
      }
    }

    // Default simulation fallback (zero network/cloud requirements)
    const simulatedId = `sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    console.log(`[EmailDispatcher Simulated] To: ${to} | Subject: "${subject}" | ID: ${simulatedId}`);
    return {
      success: true,
      messageId: simulatedId,
      simulated: true,
    };
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export const emailDispatcher = EmailDispatcher.getInstance();

