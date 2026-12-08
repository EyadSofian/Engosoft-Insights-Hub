import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/linkedin/oauth/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { finishLinkedInProbe } = await import("@/lib/linkedin-oauth-probe.server");
        return finishLinkedInProbe(request);
      },
    },
  },
});
