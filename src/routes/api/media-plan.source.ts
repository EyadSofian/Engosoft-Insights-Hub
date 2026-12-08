import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/media-plan/source")({
  server: {
    handlers: {
      GET: async () => {
        const { default: data } = await import("@/lib/october-2026-media-plan-source.png?inline");
        const media = data.split(",")[1];
        if (!media) return new Response(null, { status: 503 });
        return new Response(Buffer.from(media, "base64"), {
          headers: { "content-type": "image/png", "cache-control": "private, no-store" },
        });
      },
    },
  },
});
