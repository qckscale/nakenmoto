import type {CustomValidatorResult} from 'sanity'

/** Swedish is the default language: a localized field that uses this must have Swedish text. */
export function requireSwedish(value: unknown): CustomValidatorResult {
  const swedish = (value as {sv?: string} | undefined)?.sv
  return swedish?.trim() ? true : {message: 'Swedish text is required', path: ['sv']}
}
