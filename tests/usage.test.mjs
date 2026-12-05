import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalize, summarize, dashboard } from "../lib/usage.mjs";
const raw = JSON.parse(
  readFileSync(new URL("../data/service-usage.json", import.meta.url), "utf8"),
);
const row = {
  date: "2026-10-01",
  service: "auth",
  region: "us",
  requests: 100,
  errors: 2,
  p95_ms: 10,
  cost_usd: 1,
};
test("exact duplicates collapse; ambiguous identities are quarantined", () => {
  const d = normalize([
    row,
    { ...row },
    { ...row, date: "2026-10-02" },
    { ...row, date: "2026-10-02", service: "AUTH", requests: 200 },
  ]);
  assert.equal(d.rows.length, 1);
  assert.ok(d.issues.some((i) => i.type === "duplicate"));
  assert.ok(d.issues.some((i) => i.type === "conflict"));
});
test("invalid optional metrics do not discard valid traffic", () => {
  const d = normalize([{ ...row, cost_usd: -1, p95_ms: null }]);
  const s = summarize(d.rows);
  assert.equal(s.requests, 100);
  assert.equal(s.spend, null);
  assert.equal(s.avgP95, null);
  assert.equal(s.errorRate, 2);
});
test("weighted rate uses total requests; filters are applied together", () => {
  const d = normalize([
    row,
    { ...row, date: "2026-10-02", requests: 900, errors: 9 },
    { ...row, service: "other" },
  ]);
  assert.ok(
    Math.abs(
      summarize(d.rows.filter((r) => r.service === "auth")).errorRate - 1.1,
    ) < 1e-10,
  );
  assert.equal(
    dashboard(d, { service: "auth", from: "2026-10-02", q: "us" }).summary
      .requests,
    900,
  );
});
test("provided dataset retains eight services and flags real issues", () => {
  const d = normalize(raw);
  assert.equal(d.services.length, 8);
  assert.equal(d.rawCount, 241);
  assert.equal(d.rows.length, 238);
  assert.equal(d.issues.filter((i) => i.type === "missing_latency").length, 2);
  assert.ok(
    d.issues.some(
      (i) => i.type === "missing_day" && i.service === "web-gateway",
    ),
  );
});
test("regression compares equal windows and rejects inadequate history", () => {
  const d = normalize(
    Array.from({ length: 14 }, (_, i) => ({
      ...row,
      date: `2026-10-${String(i + 1).padStart(2, "0")}`,
      errors: i < 7 ? 1 : 4,
    })),
  );
  assert.equal(dashboard(d).alerts.length, 1);
  assert.equal(dashboard(d, { from: "2026-10-08" }).alerts.length, 0);
});

const oct19 = { from: "2026-10-19", to: "2026-10-19" };

test("October 19 includes traffic from six of eight services", () => {
  const data = normalize(raw);
  const { summary, series } = dashboard(data, oct19);
  assert.equal(series.length, 1);
  for (const item of [summary, series[0]]) {
    assert.equal(item.count, 6);
    assert.equal(item.reportingServices, 6);
    assert.equal(item.expectedServices, 8);
    assert.ok(item.requests > 0);
  }
  assert.equal(dashboard(data).summary.reportingServices, 8);
});

test("October 19 payments-api has no observation", () => {
  const { summary, series } = dashboard(normalize(raw), {
    ...oct19,
    service: "payments-api",
  });
  for (const item of [summary, series[0]]) {
    assert.equal(item.requests, 0);
    assert.equal(item.count, 0);
    assert.equal(item.reportingServices, 0);
    assert.equal(item.expectedServices, 1);
  }
});

test("an observed zero counts as a reporting service", () => {
  const { summary, series } = dashboard(
    normalize([{ ...row, requests: 0, errors: 0 }]),
  );
  for (const item of [summary, series[0]]) {
    assert.equal(item.requests, 0);
    assert.equal(item.count, 1);
    assert.equal(item.reportingServices, 1);
    assert.equal(item.expectedServices, 1);
  }
});
