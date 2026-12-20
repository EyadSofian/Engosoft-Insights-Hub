import assert from "node:assert/strict";
import {
  chatwootWebhookQueueIdle,
  chatwootWebhookQueueStats,
  enqueueChatwootWebhookJob,
} from "../src/lib/chatwoot-webhook-queue.server.ts";
import {
  getChatwootPhoneConversationEvidence,
  ingestChatwootPhoneWebhook,
} from "../src/lib/chatwoot.server.ts";

process.env.CHATWOOT_BASE_URL = "https://chat.example.test";
process.env.CHATWOOT_ACCOUNT_ID = "2";
process.env.CHATWOOT_API_TOKEN = "test-token";
delete process.env.DATABASE_URL;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

{
  // Background work is bounded, and one failure does not stop the rest.
  let running = 0;
  let peak = 0;
  let done = 0;
  for (let index = 0; index < 12; index += 1) {
    enqueueChatwootWebhookJob("test", async () => {
      running += 1;
      peak = Math.max(peak, running);
      await sleep(10);
      running -= 1;
      if (index === 3) throw new Error("one job fails");
      done += 1;
    });
  }
  const { concurrency } = chatwootWebhookQueueStats();
  await chatwootWebhookQueueIdle();
  assert.equal(done, 11, "every other job still runs");
  assert.ok(peak <= concurrency, `at most ${concurrency} jobs run at once (saw ${peak})`);
  assert.ok(peak > 1, "jobs run in parallel");
  assert.deepEqual(
    { active: chatwootWebhookQueueStats().active, queued: chatwootWebhookQueueStats().queued },
    { active: 0, queued: 0 },
  );
}

{
  // Two events for one phone arrive together: both conversations survive the merge.
  globalThis.fetch = async () => {
    throw new Error("the webhook path must not call Chatwoot");
  };
  const event = (conversationId, at) => ({
    event: "message_created",
    created_at: at,
    message_type: "incoming",
    sender: { id: 81, type: "contact", name: "Customer" },
    contact: { id: 81, name: "Customer", phone_number: "+966500000777" },
    conversation: { id: conversationId, status: "open", meta: {} },
  });
  const results = await Promise.all([
    ingestChatwootPhoneWebhook(event(501, 1_893_456_100)),
    ingestChatwootPhoneWebhook(event(502, 1_893_456_200)),
    ingestChatwootPhoneWebhook(event(501, 1_893_456_300)),
  ]);
  assert.ok(results.every((result) => result.accepted));
  const evidence = await getChatwootPhoneConversationEvidence(["0500000777"]);
  const rows = evidence.evidence.get("500000777");
  assert.deepEqual(
    rows.map((row) => row.conversationId).sort(),
    [501, 502],
    "no concurrent event overwrote another conversation",
  );
  assert.equal(rows.find((row) => row.conversationId === 501).customerMessagedAt, 1_893_456_300);
}

console.log("Chatwoot webhook queue tests passed.");
