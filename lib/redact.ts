/**
 * Sensitive Data Redaction Utility
 *
 * Sanitizes objects, error properties, and logging contexts to prevent
 * accidental leakage of credentials, tokens, cookies, secrets, or card numbers
 * to telemetry backends like PostHog or OpenTelemetry.
 */

const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /authorization/i,
  /cookie/i,
  /credential/i,
  /signature/i,
  /cvv/i,
  /pan/i,
  /pin/i,
  /(credit|debit)?card[_-]?(number|num|no)/i,
  /api[_-]?key/i,
  /private[_-]?key/i,
  /auth[_-]?token/i,
];

const SENSITIVE_VALUE_REGEXES = [
  // Bearer tokens
  /Bearer\s+[A-Za-z0-9\-_.]+/gi,
  // Standard API secret prefixes (Clerk, Razorpay, PostHog, etc.)
  /(sk_test_[A-Za-z0-9_-]+|sk_live_[A-Za-z0-9_-]+|rzp_test_[A-Za-z0-9_-]+|rzp_live_[A-Za-z0-9_-]+|phx_[A-Za-z0-9_-]+)/g,
];

const REDACTED_PLACEHOLDER = '[REDACTED]';

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

export function sanitizeString(value: string): string {
  let sanitized = value;
  for (const regex of SENSITIVE_VALUE_REGEXES) {
    sanitized = sanitized.replace(regex, REDACTED_PLACEHOLDER);
  }
  return sanitized;
}

export function redactSensitiveData<T>(input: T, maxDepth = 6, currentDepth = 0): T {
  if (currentDepth > maxDepth || input === null || input === undefined) {
    return input;
  }

  if (typeof input === 'string') {
    return sanitizeString(input) as unknown as T;
  }

  if (typeof input !== 'object') {
    return input;
  }

  if (Array.isArray(input)) {
    return input.map((item) =>
      redactSensitiveData(item, maxDepth, currentDepth + 1)
    ) as unknown as T;
  }

  if (input instanceof Error) {
    const errorCopy: Record<string, any> = {
      name: input.name,
      message: sanitizeString(input.message),
      stack: input.stack ? sanitizeString(input.stack) : undefined,
    };
    for (const [key, val] of Object.entries(input)) {
      if (isSensitiveKey(key)) {
        errorCopy[key] = REDACTED_PLACEHOLDER;
      } else {
        errorCopy[key] = redactSensitiveData(val, maxDepth, currentDepth + 1);
      }
    }
    return errorCopy as unknown as T;
  }

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(input)) {
    if (isSensitiveKey(key)) {
      result[key] = REDACTED_PLACEHOLDER;
    } else {
      result[key] = redactSensitiveData(value, maxDepth, currentDepth + 1);
    }
  }

  return result as unknown as T;
}
