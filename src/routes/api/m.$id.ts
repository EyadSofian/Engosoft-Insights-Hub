import { createFileRoute } from "@tanstack/react-router";

/**
 * Redirects a short media link (see mcp-short-media.server.ts) to the creative's original URL.
 * Public, like static assets: it only ever redirects to a URL this server handed to the MCP caller.
 */
export const Route = createFileRoute("/api/m/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { resolveShortMedia } = await import("@/lib/mcp-short-media.server");
        const url = resolveShortMedia(params.id);
        if (!url)
          return new Response("Not found", {
            status: 404,
            headers: { "cache-control": "no-store" },
          });
        return new Response(null, {
          status: 302,
          headers: {
            location: url,
            "cache-control": "private, max-age=3600",
            "referrer-policy": "no-referrer",
          },
        });
      },
    },
  },
});
