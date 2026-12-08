import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/linkedin/connect")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { readWorkspaceSession } = await import("@/lib/admin-auth.server");
        const { linkedInVaultReady } = await import("@/lib/linkedin-ads.server");
        const { LINKEDIN_PROBE_ORIGIN, makeProbeLink } =
          await import("@/lib/linkedin-oauth-probe.server");
        const user = readWorkspaceSession(request);
        const headers = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
        if (
          !user ||
          !["owner", "admin", "super_admin"].includes(user.role) ||
          request.headers.get("origin") !== LINKEDIN_PROBE_ORIGIN
        ) {
          return new Response("Access denied.", { status: 403, headers });
        }
        try {
          if (!linkedInVaultReady()) throw new Error("Not configured");
          return new Response(null, {
            status: 303,
            headers: { ...headers, location: makeProbeLink(Date.now(), "connect") },
          });
        } catch {
          return new Response("LinkedIn is not configured on this deployment.", {
            status: 503,
            headers,
          });
        }
      },
    },
  },
});
