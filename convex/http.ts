import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

/**
 * Porter 3PL Delivery Webhook Handler:
 * - Validates header `x-api-key` against `PORTER_WEBHOOK_TOKEN` / `PORTER_API_KEY`.
 * - Invokes internal mutation `processPorterWebhook`.
 * - Routes: POST `/porter/order_update` (Legacy Rails route) and `/porter-webhook`.
 */
export const handlePorterWebhook = httpAction(async (ctx, request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const expectedToken =
    process.env.PORTER_WEBHOOK_TOKEN || process.env.PORTER_API_KEY;
  const receivedToken = request.headers.get("x-api-key");

  if (!expectedToken || receivedToken !== expectedToken) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const payload = await request.json();
    const result = await ctx.runMutation(
      internal.orderDelivers.processPorterWebhook,
      {
        payload,
      }
    );

    return new Response(JSON.stringify({ success: true, ...result }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err?.message || "Invalid webhook payload" }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
});

http.route({
  path: "/porter/order_update",
  method: "POST",
  handler: handlePorterWebhook,
});

http.route({
  path: "/porter-webhook",
  method: "POST",
  handler: handlePorterWebhook,
});

/**
 * OIDC Discovery & JWKS endpoints for self-issued App Store / Play Store
 * reviewer session JWTs (see convex/reviewerAccess.ts and convex/auth.config.ts).
 * Called automatically by Convex's auth verifier — not by the app directly.
 */
http.route({
  path: "/.well-known/openid-configuration",
  method: "GET",
  handler: httpAction(async () => {
    const issuer = process.env.CONVEX_SITE_URL?.trim().replace(/\/+$/, "");
    if (!issuer) {
      return new Response(
        JSON.stringify({ error: "CONVEX_SITE_URL is not configured" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({
        issuer,
        jwks_uri: `${issuer}/.well-known/jwks.json`,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=300",
        },
      }
    );
  }),
});

http.route({
  path: "/.well-known/jwks.json",
  method: "GET",
  handler: httpAction(async () => {
    const rawJwks = process.env.REVIEWER_JWT_PUBLIC_JWKS?.trim();
    if (!rawJwks) {
      return new Response(JSON.stringify({ keys: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(rawJwks, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=300",
      },
    });
  }),
});

export default http;

