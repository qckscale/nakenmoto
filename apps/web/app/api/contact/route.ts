import { NextResponse } from "next/server";
import {
  HONEYPOT_FIELD,
  validateContact,
  type ContactError,
  type ContactResult,
} from "@/lib/contact";
import { getEmailClient } from "@/lib/email";

// Well above the longest valid form (5000 characters of up to 3 bytes each, plus escaping).
const MAX_BODY_BYTES = 32 * 1024;

const REQUIRED_ENV = ["RESEND_API_KEY", "CONTACT_FROM", "CONTACT_TO"] as const;

const reply = (body: ContactResult, status = 200) =>
  NextResponse.json(body, { status });
const fail = (error: ContactError, status: number) =>
  reply({ ok: false, error }, status);

async function readBody(
  request: Request
): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return null;
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES)
    return null;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return null;
    const body = JSON.parse(raw);
    return body && typeof body === "object" ? body : null;
  } catch {
    // Not logged: the parser quotes the visitor's text in its message.
    return null;
  }
}

// The rate limit is set in the Vercel firewall (phase 18); memory is not shared on serverless.
export async function POST(request: Request) {
  const body = await readBody(request);
  if (!body) return fail("invalid_body", 400);

  if (body[HONEYPOT_FIELD]) return reply({ ok: true });

  const result = validateContact(body);
  if (!result.ok) return fail(result.error, 400);

  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    console.error(`Contact form not configured, missing: ${missing.join(", ")}`);
    return fail("not_configured", 503);
  }

  const { name, email, subject, message } = result.data;
  try {
    const { error } = await getEmailClient().emails.send({
      from: process.env.CONTACT_FROM!,
      to: process.env.CONTACT_TO!,
      replyTo: email,
      subject: `Contact form: ${subject}`,
      text: `Name: ${name}\nEmail: ${email}\nSubject: ${subject}\n\n${message}`,
    });
    if (!error) return reply({ ok: true });
    // Code and status only: the error message can quote the visitor's address.
    console.error("Contact email failed:", error.name, error.statusCode);
  } catch (err) {
    console.error(
      "Contact email failed:",
      err instanceof Error ? err.name : "unknown error"
    );
  }
  return fail("send_failed", 502);
}
