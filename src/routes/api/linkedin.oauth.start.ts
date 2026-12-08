import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/linkedin/oauth/start")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { startLinkedInProbe } = await import("@/lib/linkedin-oauth-probe.server");
        return startLinkedInProbe(request);
      },
    },
  },
});
