// Shared by the contact form (client) and app/api/contact (server).

export const INQUIRY_TYPES = [
  "product_question",
  "returns_exchanges",
  "shipping",
  "general_inquiry",
] as const;

export const CONTACT_LIMITS = { name: 100, email: 254, message: 5000 } as const;

// Hidden field that only bots fill in. The name must not look like anything a browser autofills.
export const HONEYPOT_FIELD = "homepage";

export type InquiryType = (typeof INQUIRY_TYPES)[number];

export type ContactMessage = {
  name: string;
  email: string;
  subject: InquiryType;
  message: string;
};

export type ContactError =
  | "invalid_body"
  | "invalid_name"
  | "invalid_email"
  | "invalid_subject"
  | "invalid_message"
  | "not_configured"
  | "send_failed";

export type ContactResult = { ok: true } | { ok: false; error: ContactError };

const LINE_BREAK = /[\r\n\u2028\u2029]/;
const EMAIL = /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/;

// Browsers count a line break as one character, so CRLF must not count as two.
const clean = (value: unknown) =>
  typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";

export function validateContact(
  input: Record<string, unknown>
): { ok: true; data: ContactMessage } | { ok: false; error: ContactError } {
  const name = clean(input.name);
  const email = clean(input.email);
  const message = clean(input.message);
  const subject = INQUIRY_TYPES.find((type) => type === input.subject);

  if (!name || name.length > CONTACT_LIMITS.name || LINE_BREAK.test(name))
    return { ok: false, error: "invalid_name" };
  if (email.length > CONTACT_LIMITS.email || !EMAIL.test(email))
    return { ok: false, error: "invalid_email" };
  if (!subject) return { ok: false, error: "invalid_subject" };
  if (!message || message.length > CONTACT_LIMITS.message)
    return { ok: false, error: "invalid_message" };

  return { ok: true, data: { name, email, subject, message } };
}

// Posts the form. Only an explicit `ok: true` from the server counts as sent.
export async function sendContact(form: FormData): Promise<ContactResult> {
  try {
    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(form)),
    });
    const result = await response.json();
    if (response.ok && result?.ok === true) return { ok: true };
    // Errors from the hosting platform have another shape than ours.
    const error = typeof result?.error === "string" ? result.error : "send_failed";
    return { ok: false, error };
  } catch {
    return { ok: false, error: "send_failed" };
  }
}
