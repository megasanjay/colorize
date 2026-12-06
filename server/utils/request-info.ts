import type { H3Event } from "h3";

/** Decode a header Vercel URL-encodes, like x-vercel-ip-city. */
const decodeHeader = (value: string | undefined) => {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** Cap free-form header values so one request can't store a huge string. */
const cap = (value: string | undefined, max = 512) =>
  value ? value.slice(0, max) : null;

/**
 * What the server knows about who sent a request. On Vercel the client IP is
 * the first x-forwarded-for entry and location comes from x-vercel-ip-*;
 * locally these are mostly null.
 */
export const getRequestInfo = (event: H3Event) => {
  const header = (name: string) => getRequestHeader(event, name);
  return {
    ip: getRequestIP(event, { xForwardedFor: true }) ?? null,
    userAgent: cap(header("user-agent")),
    acceptLanguage: cap(header("accept-language"), 128),
    country: cap(header("x-vercel-ip-country"), 8),
    region: cap(header("x-vercel-ip-country-region"), 16),
    city: cap(decodeHeader(header("x-vercel-ip-city")) ?? undefined, 128),
  };
};
