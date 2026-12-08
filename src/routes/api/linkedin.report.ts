import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/linkedin/report")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { readWorkspaceSession } = await import("@/lib/admin-auth.server");
        const { linkedInReportPeriod, readLinkedInAds } = await import("@/lib/linkedin-ads.server");
        const headers = { "cache-control": "private, no-store", vary: "cookie" };
        const user = readWorkspaceSession(request);
        if (!user)
          return Response.json({ error: "Open Insights Hub from Qodo." }, { status: 401, headers });
        const range = new URL(request.url).searchParams;
        const period = linkedInReportPeriod(range.get("from"), range.get("to"));
        if (!period)
          return Response.json(
            { error: "Choose a date range of up to one year ending today or earlier." },
            { status: 400, headers },
          );
        const canConnect = ["owner", "admin", "super_admin"].includes(user.role);
        try {
          return Response.json(
            { ...(await readLinkedInAds(period.from, period.to)), canConnect },
            { headers },
          );
        } catch {
          return Response.json(
            { error: "LinkedIn could not return a complete report. Please retry." },
            { status: 502, headers },
          );
        }
      },
    },
  },
});
