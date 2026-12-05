"use client";
import { useEffect, useState } from "react";
const num = new Intl.NumberFormat("en-US"),
  compact = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }),
  money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const pct = (x) => (x == null ? "—" : `${x.toFixed(2)}%`);
const day = (x) =>
  new Date(x + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const coverage = (r) =>
  `${r.reportingServices} of ${r.expectedServices} ${r.expectedServices === 1 ? "service" : "services"} reporting`;
function Trend({ series }) {
  const max = Math.max(1, ...series.map((r) => r.requests));
  const ticks = Math.min(5, series.length);
  const labelIndices = new Set(
    Array.from({ length: ticks }, (_, i) =>
      Math.round((i * (series.length - 1)) / Math.max(1, ticks - 1)),
    ),
  );
  return (
    <div className="chart" aria-label="Daily request totals">
      <div className="axis">
        <span>{compact.format(max)}</span>
        <span>{compact.format(max / 2)}</span>
        <span>0</span>
      </div>
      <div className="plot">
        <div className="gridlines" />
        <div className="bars">
          {series.map((r, i) => {
            const label = `${day(r.date)} · Requests: ${r.count ? num.format(r.requests) : "No observation"} · ${coverage(r)}`;
            return (
              <div
                className="bar-slot"
                key={r.date}
                tabIndex={0}
                role="img"
                aria-label={label}
              >
                <div
                  className={`bar ${!r.count ? "missing" : r.reportingServices < r.expectedServices ? "partial" : ""}`}
                  style={{
                    height: r.count ? `${(r.requests / max) * 100}%` : "3px",
                  }}
                />
                <span
                  className={i < series.length / 2 ? "bar-tooltip" : "bar-tooltip align-right"}
                  aria-hidden="true"
                >
                  {label}
                </span>
                {labelIndices.has(i) && (
                  <span className="date-label">{day(r.date)}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
export default function Page() {
  const [filters, setFilters] = useState({
      service: "",
      from: "",
      to: "",
      q: "",
    }),
    [data, setData] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const p = new URLSearchParams(
          Object.entries(filters).filter(([, v]) => v),
        );
        const res = await fetch("/api/usage?" + p, { signal: ctrl.signal });
        const json = await res.json();
        if (!res.ok) throw Error(json.error || "Request failed");
        setData(json);
      } catch (e) {
        if (e.name !== "AbortError") setError(e.message);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [filters]);
  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v }));
  const summary = data?.summary;
  const from = filters.from || data?.options.from;
  const to = filters.to || data?.options.to;
  return (
    <main>
      <header className="header">
        <div className="brand">
          <span className="mark">↗</span>
          <span>
            Service<span className="accent">Pulse</span>
          </span>
        </div>
        <span className="status">
          <i /> Historical dataset · UTC
        </span>
      </header>
      <section className="intro">
        <div>
          <p className="eyebrow">OPERATIONS / OVERVIEW</p>
          <h1>Service overview</h1>
          <p className="muted">
            Understand demand, spot reliability regressions and prioritize your
            next action.
          </p>
        </div>
        <div className="period">
          {from && to
            ? `${from === to ? "" : day(from) + " – "}${day(to)}, ${to.slice(0, 4)}`
            : "October 2026"}
        </div>
      </section>
      <section className="filters" aria-label="Dashboard filters">
        <label>
          Service
          <select
            value={filters.service}
            onChange={(e) => set("service", e.target.value)}
          >
            <option value="">All services</option>
            {data?.options.services.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            min={data?.options.from}
            max={data?.options.to}
            value={filters.from || data?.options.from || ""}
            onChange={(e) => set("from", e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            min={data?.options.from}
            max={data?.options.to}
            value={filters.to || data?.options.to || ""}
            onChange={(e) => set("to", e.target.value)}
          />
        </label>
        <label className="search">
          Search
          <input
            type="search"
            placeholder="Service or region"
            value={filters.q}
            onChange={(e) => set("q", e.target.value)}
          />
        </label>
        <button
          onClick={() => setFilters({ service: "", from: "", to: "", q: "" })}
        >
          Reset
        </button>
      </section>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading && (
        <p role="status" className="muted">
          Updating dashboard…
        </p>
      )}
      {data && !error && (
        <>
          <section className="kpis">
            <article>
              <p>Total requests</p>
              <strong>
                {summary.count
                  ? compact.format(summary.requests)
                  : "No observation"}
              </strong>
              <small>{coverage(summary)}</small>
            </article>
            <article>
              <p>Request error rate</p>
              <strong>{pct(summary.errorRate)}</strong>
              <small>
                {num.format(summary.errors)} errors · weighted by requests
              </small>
            </article>
            <article>
              <p>Known spend</p>
              <strong>
                {summary.spend == null ? "—" : money.format(summary.spend)}
              </strong>
              <small>
                {summary.costCoverage}/{summary.count} records with valid cost
              </small>
            </article>
          </section>
          <section className="panel insight">
            <div>
              <p className="eyebrow">ACTION CENTER</p>
              <h2>
                {data.alerts.length
                  ? "Reliability regression detected"
                  : "No flagged reliability regression"}
              </h2>
              <p className="muted">
                Latest seven selected days vs preceding seven; flags ≥0.2
                percentage point and ≥25% relative increase, with at least five
                observed days per window.
              </p>
            </div>
            {data.alerts.length ? (
              <div className="alerts">
                {data.alerts.map((a) => (
                  <div key={a.service}>
                    <b>{a.service}</b>
                    <span>
                      {pct(a.previous)} → {pct(a.recent)} (+
                      {a.change.toFixed(2)} pp)
                    </span>
                    <button onClick={() => set("service", a.service)}>
                      Investigate
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">
                A short or incomplete date range may not support comparison.
              </p>
            )}
          </section>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Request volume</h2>
                <p className="muted">
                  Daily totals from available observations. Stripes indicate
                  partial coverage.
                </p>
              </div>
              <span className="legend">
                <i /> Requests
              </span>
            </div>
            <Trend series={data.series} />
          </section>
          <section className="panel">
            <h2>Service performance</h2>
            <p className="muted">
              Ranked by error rate · average of observed daily p95 values, not a
              global p95.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Requests</th>
                    <th>Error rate</th>
                    <th>Avg daily p95</th>
                    <th>Known spend</th>
                    <th>Records</th>
                  </tr>
                </thead>
                <tbody>
                  {data.services.map((s) => (
                    <tr key={s.service}>
                      <td>
                        <button
                          className="service-link"
                          onClick={() => set("service", s.service)}
                        >
                          {s.service}
                        </button>
                      </td>
                      <td>{num.format(s.requests)}</td>
                      <td>{pct(s.errorRate)}</td>
                      <td>
                        {s.avgP95 == null ? "—" : `${Math.round(s.avgP95)} ms`}
                      </td>
                      <td>{s.spend == null ? "—" : money.format(s.spend)}</td>
                      <td>{s.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data.services.length && (
                <p className="empty">No records match these filters.</p>
              )}
            </div>
          </section>
          <section className="panel quality">
            <h2>Data quality</h2>
            <p>
              {data.cleanCount} trustworthy records from {data.rawCount} source
              rows across the complete dataset. {data.issues.length} quality
              notices for the selected service and date range (not
              search-filtered).
            </p>
            <details>
              <summary>Review quality notices</summary>
              <ul>
                {data.issues.map((i, index) => (
                  <li key={index}>
                    <b>
                      {i.date} · {i.service}
                    </b>{" "}
                    — {i.detail}
                  </li>
                ))}
              </ul>
            </details>
          </section>
        </>
      )}
      <footer>
        ServicePulse · Historical operations data · No missing observations
        imputed
      </footer>
    </main>
  );
}
