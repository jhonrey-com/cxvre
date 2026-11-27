/**
 * Cloudflare Pages Function: /api/waitlist
 * Handles waitlist email submissions and sends notifications or stores records.
 */

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const contentType = request.headers.get("content-type") || "";
    let email = "";

    if (contentType.includes("application/json")) {
      const body = await request.json();
      email = (body.email || "").trim().toLowerCase();
    } else {
      const formData = await request.formData();
      email = (formData.get("email") || "").toString().trim().toLowerCase();
    }

    // Basic RFC 5322 regex validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      return new Response(
        JSON.stringify({ success: false, error: "Please enter a valid email address." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const timestamp = new Date().toISOString();
    const clientIp = request.headers.get("cf-connecting-ip") || "unknown";
    const country = request.headers.get("cf-ipcountry") || "PH";

    // 1. If Cloudflare KV namespace is bound (e.g. WAITLIST_KV), store it:
    if (env && env.WAITLIST_KV) {
      await env.WAITLIST_KV.put(
        `waitlist:${email}`,
        JSON.stringify({ email, timestamp, clientIp, country })
      );
    }

    // 2. If Cloudflare D1 database is bound (e.g. DB), insert it:
    if (env && env.DB) {
      try {
        await env.DB.prepare(
          "INSERT OR IGNORE INTO waitlist (email, country, created_at) VALUES (?, ?, ?)"
        ).bind(email, country, timestamp).run();
      } catch (err) {
        console.error("D1 Insert Error:", err);
      }
    }

    // 3. If Resend or SendGrid API key is configured, send email to waitlist@cxvre.com:
    if (env && env.RESEND_API_KEY) {
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "CXVRE Waitlist <notifications@cxvre.com>",
            to: ["waitlist@cxvre.com"],
            subject: `[CXVRE Waitlist] New signup: ${email}`,
            text: `A new user just requested early access to CXVRE!\n\nEmail: ${email}\nCountry: ${country}\nTime: ${timestamp}\nIP: ${clientIp}`,
          }),
        });
      } catch (emailErr) {
        console.error("Resend API Error:", emailErr);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "You have been added to the CXVRE early access list.",
        email,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Waitlist Error:", error);
    return new Response(
      JSON.stringify({ success: false, error: "Failed to process waitlist request." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}

