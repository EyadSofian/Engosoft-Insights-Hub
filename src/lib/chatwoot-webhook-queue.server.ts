// Chatwoot delivers every subscriber's webhooks from one shared job queue, so a
// slow answer here delays every other integration (bots included). The webhook
// therefore answers after one durable inbox write; projection (Meta, CRM,
// Chatwoot label writes, phone evidence) runs here, a few at a time.
//
// Nothing is lost on a restart: an event recorded but not yet projected stays
// pending in chatwoot_event_inbox and the reconcile job replays it.

const MAX_CONCURRENT_JOBS = Math.max(1, Number(process.env.CHATWOOT_WEBHOOK_CONCURRENCY) || 4);
const MAX_QUEUED_JOBS = Math.max(100, Number(process.env.CHATWOOT_WEBHOOK_QUEUE_LIMIT) || 5_000);

type Job = { name: string; run: () => Promise<unknown> };

const queue: Job[] = [];
let active = 0;
let dropped = 0;

export function enqueueChatwootWebhookJob(name: string, run: () => Promise<unknown>): boolean {
  if (queue.length >= MAX_QUEUED_JOBS) {
    dropped += 1;
    if (dropped === 1 || dropped % 100 === 0) {
      console.error("[chatwoot-webhook] queue full; reconcile will replay", { dropped });
    }
    return false;
  }
  queue.push({ name, run });
  drain();
  return true;
}

function drain(): void {
  while (active < MAX_CONCURRENT_JOBS && queue.length) {
    const job = queue.shift()!;
    active += 1;
    void job
      .run()
      .catch((error) => {
        // Never log payloads, contacts or secrets; the inbox keeps the failure.
        console.error("[chatwoot-webhook] background processing failed", {
          job: job.name,
          message: error instanceof Error ? error.message.slice(0, 240) : "processing failed",
        });
      })
      .finally(() => {
        active -= 1;
        drain();
      });
  }
}

export function chatwootWebhookQueueStats() {
  return { active, queued: queue.length, dropped, concurrency: MAX_CONCURRENT_JOBS };
}

/** Test hook: resolves once every queued and running job has settled. */
export async function chatwootWebhookQueueIdle(): Promise<void> {
  while (active || queue.length) await new Promise((resolve) => setTimeout(resolve, 5));
}
