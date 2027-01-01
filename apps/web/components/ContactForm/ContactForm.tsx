"use client";

import { FormEvent, useState } from "react";
import styles from "./ContactForm.module.scss";
import {
  CONTACT_LIMITS,
  HONEYPOT_FIELD,
  INQUIRY_TYPES,
  sendContact,
} from "@/lib/contact";
import { translate } from "@/lib/utils/lang/translate";
import { usePathname } from "next/navigation";

export function ContactForm() {
  const pathname = usePathname();
  const locale = pathname.startsWith("/en") ? "en" : "sv";
  const [isSending, setIsSending] = useState(false);
  const [successful, setSuccessful] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const performContact = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    setErrorKey(null);
    setIsSending(true);

    const result = await sendContact(new FormData(ev.currentTarget));
    if (result.ok) {
      setSuccessful(true);
    } else {
      setErrorKey(
        result.error.startsWith("invalid_")
          ? "contact_error_invalid"
          : "contact_error_failed"
      );
    }
    setIsSending(false);
  };

  return (
    <>
      <section className={styles.contactForm}>
        <div className="container-width">
          <h2 className="heading-2">{translate("contact", locale)}</h2>

          <div className={styles.sectionWrapper}>
            {successful ? (
              <p className={styles.submitSuccess} role="status">
                {translate(
                  "thank_you_for_contacting_us_we_will_reach_back_to_you_as_soon_as_possible",
                  locale
                )}
              </p>
            ) : (
              // method="post" keeps the fields out of the URL if the form is sent before hydration
              <form
                method="post"
                onSubmit={performContact}
                className={styles.contactFormForm}
              >
                <div className={styles.contactFormInput}>
                  <label htmlFor="name">{translate("full_name", locale)}</label>
                  <input
                    required
                    type="text"
                    id="name"
                    name="name"
                    autoComplete="name"
                    maxLength={CONTACT_LIMITS.name}
                  />
                </div>
                <div className={styles.contactFormInput}>
                  <label htmlFor="email">{translate("email", locale)}</label>
                  <input
                    required
                    type="email"
                    id="email"
                    name="email"
                    autoComplete="email"
                    maxLength={CONTACT_LIMITS.email}
                  />
                </div>
                <div className={styles.contactFormInput}>
                  <label htmlFor="subject">
                    {translate("what_can_we_help_with", locale)}
                  </label>
                  <select id="subject" name="subject" required>
                    <option value=""></option>
                    {INQUIRY_TYPES.map((key) => (
                      <option key={key} value={key}>
                        {translate(key, locale)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.contactFormInput}>
                  <label htmlFor="message">
                    {translate("message", locale)}
                  </label>
                  <textarea
                    required
                    id="message"
                    name="message"
                    autoComplete="off"
                    maxLength={CONTACT_LIMITS.message}
                  ></textarea>
                </div>
                <div className="visually-hidden" aria-hidden="true">
                  <input
                    type="text"
                    name={HONEYPOT_FIELD}
                    tabIndex={-1}
                    autoComplete="off"
                  />
                </div>
                {errorKey && (
                  <p className={styles.submitError} role="alert">
                    {translate(errorKey, locale)}
                  </p>
                )}
                <button
                  disabled={isSending}
                  type="submit"
                  className="primary fullwidth"
                >
                  {translate("contact", locale)}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
