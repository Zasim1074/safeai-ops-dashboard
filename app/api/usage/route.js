import raw from "../../../data/service-usage.json";
import { normalize, dashboard } from "../../../lib/usage.mjs";
const data = normalize(raw);
export function GET(request) {
  const p = new URL(request.url).searchParams;
  const filters = Object.fromEntries(
    ["service", "from", "to", "q"].map((k) => [k, p.get(k) || ""]),
  );
  for (const k of ["from", "to"])
    if (
      filters[k] &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(filters[k]) ||
        Number.isNaN(Date.parse(filters[k])) ||
        new Date(filters[k]).toISOString().slice(0, 10) !== filters[k])
    )
      return Response.json({ error: "Invalid date filter" }, { status: 400 });
  if (filters.from && filters.to && filters.from > filters.to)
    return Response.json(
      { error: "Start date must precede end date" },
      { status: 400 },
    );
  if (filters.service && !data.services.includes(filters.service))
    return Response.json({ error: "Unknown service" }, { status: 400 });
  return Response.json(dashboard(data, filters));
}
