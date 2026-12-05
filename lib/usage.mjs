const validNumber = (v) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
const validDate = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
export function normalize(raw) {
  const issues = [],
    groups = new Map();
  const report = (type, row, detail) =>
    issues.push({
      type,
      date: row.date ?? null,
      service: row.service ?? null,
      detail,
    });
  for (const source of raw) {
    if (!source || typeof source !== "object") continue;
    const service =
      typeof source.service === "string"
        ? source.service.trim().toLowerCase()
        : "";
    const region =
      typeof source.region === "string"
        ? source.region.trim().toLowerCase()
        : "";
    if (
      !validDate(source.date) ||
      !service ||
      !region ||
      !validNumber(source.requests) ||
      !Number.isInteger(source.requests) ||
      !validNumber(source.errors) ||
      !Number.isInteger(source.errors) ||
      source.errors > source.requests
    ) {
      report(
        "invalid_record",
        source,
        "Invalid date, identity or request/error count; excluded.",
      );
      continue;
    }
    const row = {
      date: source.date,
      service,
      region,
      requests: source.requests,
      errors: source.errors,
      p95_ms: validNumber(source.p95_ms) ? source.p95_ms : null,
      cost_usd: validNumber(source.cost_usd) ? source.cost_usd : null,
    };
    if (source.service !== service)
      report("service_case", row, "Service name normalized.");
    if (row.p95_ms === null)
      report(
        "missing_latency",
        row,
        "Latency unavailable; omitted from latency averages.",
      );
    if (row.cost_usd === null)
      report(
        "invalid_cost",
        row,
        "Cost unavailable; omitted from known spend.",
      );
    const key = `${row.date}|${service}|${region}`;
    if (!groups.has(key)) groups.set(key, []);
    const group = groups.get(key);
    if (group.some((x) => JSON.stringify(x) === JSON.stringify(row))) {
      report("duplicate", row, "Identical record removed.");
      continue;
    }
    group.push(row);
  }
  const rows = [];
  for (const group of groups.values()) {
    if (group.length > 1) {
      report(
        "conflict",
        group[0],
        "Conflicting records for the same date/service/region; all excluded, no guessed reassignment.",
      );
      continue;
    }
    rows.push(group[0]);
  }
  rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
  );
  const dates = [
    ...new Set(raw.filter((r) => r && validDate(r.date)).map((r) => r.date)),
  ].sort();
  const services = [
    ...new Set([...groups.values()].flat().map((r) => r.service)),
  ].sort();
  const available = new Set(rows.map((r) => `${r.date}|${r.service}`));
  for (const date of dates)
    for (const service of services)
      if (!available.has(`${date}|${service}`))
        report(
          "missing_day",
          { date, service },
          "No trustworthy observation for this service/day.",
        );
  return { rows, issues, dates, services, rawCount: raw.length };
}
export function summarize(rows, expectedServices) {
  const reportingServices = new Set(rows.map((r) => r.service)).size;
  const requests = rows.reduce((s, r) => s + r.requests, 0),
    errors = rows.reduce((s, r) => s + r.errors, 0);
  const costs = rows.filter((r) => r.cost_usd !== null),
    latencies = rows.filter((r) => r.p95_ms !== null);
  return {
    requests,
    errors,
    errorRate: requests ? (errors / requests) * 100 : null,
    spend: costs.length ? costs.reduce((s, r) => s + r.cost_usd, 0) : null,
    costCoverage: costs.length,
    avgP95: latencies.length
      ? latencies.reduce((s, r) => s + r.p95_ms, 0) / latencies.length
      : null,
    latencyCoverage: latencies.length,
    count: rows.length,
    reportingServices,
    expectedServices: expectedServices ?? reportingServices,
  };
}
export function dashboard(data, filters = {}) {
  const { service = "", from = "", to = "", q = "" } = filters;
  const query = q.trim().toLowerCase();
  const inScope = (r) =>
    (!service || r.service === service) &&
    (!from || r.date >= from) &&
    (!to || r.date <= to) &&
    (!query || `${r.service} ${r.region ?? ""}`.includes(query));
  const rows = data.rows.filter(inScope);
  const dates = data.dates.filter(
    (d) => (!from || d >= from) && (!to || d <= to),
  );
  const expectedServices = service ? 1 : data.services.length;
  const series = dates.map((date) => ({
    date,
    ...summarize(
      rows.filter((r) => r.date === date),
      expectedServices,
    ),
  }));
  const services = data.services
    .filter((s) => rows.some((r) => r.service === s))
    .map((service) => ({
      service,
      ...summarize(rows.filter((r) => r.service === service)),
    }))
    .sort((a, b) => (b.errorRate ?? -1) - (a.errorRate ?? -1));
  const recent = dates.slice(-7),
    prior = dates.slice(-14, -7);
  const alerts = services
    .flatMap(({ service }) => {
      const a = rows.filter(
          (r) => r.service === service && recent.includes(r.date),
        ),
        b = rows.filter((r) => r.service === service && prior.includes(r.date));
      if (
        new Set(a.map((r) => r.date)).size < 5 ||
        new Set(b.map((r) => r.date)).size < 5 ||
        prior.length < 7
      )
        return [];
      const x = summarize(a),
        y = summarize(b);
      if (x.errorRate === null || y.errorRate === null) return [];
      const change = x.errorRate - y.errorRate;
      return change >= 0.2 && x.errorRate >= y.errorRate * 1.25
        ? [{ service, recent: x.errorRate, previous: y.errorRate, change }]
        : [];
    })
    .sort((a, b) => b.change - a.change);
  return {
    summary: summarize(rows, expectedServices),
    series,
    services,
    alerts,
    rows,
    issues: data.issues.filter(
      (r) =>
        (!service || r.service === service) &&
        (!from || !r.date || r.date >= from) &&
        (!to || !r.date || r.date <= to),
    ),
    options: {
      services: data.services,
      from: data.dates[0],
      to: data.dates.at(-1),
    },
    rawCount: data.rawCount,
    cleanCount: data.rows.length,
  };
}
