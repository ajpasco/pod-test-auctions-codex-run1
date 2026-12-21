import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { developmentServer, webSettings } from "./lib/env";

export function proxy(request: NextRequest) {
  const settings = webSettings();
  const nonce = Buffer.from(randomUUID()).toString("base64");
  const devScript = developmentServer() ? " 'unsafe-eval'" : "";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devScript}`,
    `style-src 'self' 'nonce-${nonce}'`,
    settings.hosted
      ? "connect-src 'self' https://*.r2.cloudflarestorage.com" : "connect-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (settings.hosted) response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|design/).*)"] };
