/**
 * Error body of the v2 APIs (`application/problem+json`, RFC 9457) with the extra
 * members the APIs add. Every member is optional because proxies, CORS failures and
 * old endpoints can answer with something else.
 */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  /** Name of the broken rule, e.g. `account_link_conflict`, `unique_violation`. */
  code?: string;
  /** Conflicting field when known. */
  field?: string;
  traceId?: string;
  /** Validation errors (400): field name to messages. */
  errors?: Record<string, string[] | string>;
}
