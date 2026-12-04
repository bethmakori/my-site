import type { CapstoneProbe } from "@/lib/capstone-helpers";

function rangeWithLimit(series: number[][], limit: number): [number, number] {
  let lo = limit;
  let hi = limit;
  for (const values of series) {
    for (const v of values) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.05;
  return [lo - pad, hi + pad];
}

function binCounts(values: number[], lo: number, hi: number, nBins: number): number[] {
  const counts = Array(nBins).fill(0);
  const width = (hi - lo) / nBins;
  for (const v of values) {
    let i = Math.floor((v - lo) / width);
    if (i < 0) i = 0;
    if (i >= nBins) i = nBins - 1;
    counts[i] += 1;
  }
  return counts;
}

function money(n: number) {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function OutcomeChart({
  probe,
  results,
  recommendedId,
}: {
  probe: CapstoneProbe;
  results: Record<string, number[]>;
  recommendedId: string;
}) {
  const [optA, optB] = probe.candidates;
  const aVals = results[optA.id] ?? [];
  const bVals = results[optB.id] ?? [];
  const limit = probe.limit.atLeast;
  const unit = String(probe.scenario.params.unit);
  const nBins = 40;
  const [lo, hi] = rangeWithLimit([aVals, bVals], limit);
  const aCounts = binCounts(aVals, lo, hi, nBins);
  const bCounts = binCounts(bVals, lo, hi, nBins);
  const maxCount = Math.max(1, ...aCounts, ...bCounts);

  const W = 680;
  const panelH = 132;
  const gap = 36;
  const m = { top: 36, right: 24, bottom: 40, left: 12 };
  const innerW = W - m.left - m.right;
  const H = m.top + panelH + gap + panelH + m.bottom;
  const barW = innerW / nBins;
  const xAt = (v: number) => m.left + ((v - lo) / (hi - lo)) * innerW;
  const limitX = xAt(limit);

  function panel(y0: number, counts: number[], label: string, chosen: boolean) {
    return (
      <g>
        <text x={m.left} y={y0 - 10} fill="currentColor" fontSize="12" fontWeight={chosen ? 700 : 500}>
          {label}
          {chosen ? " · recommended" : ""}
        </text>
        <line
          x1={m.left}
          x2={m.left + innerW}
          y1={y0 + panelH}
          y2={y0 + panelH}
          stroke="var(--line)"
          strokeWidth="1"
        />
        {counts.map((c, i) => {
          const h = (c / maxCount) * (panelH - 2);
          return (
            <rect
              key={`${label}-${i}`}
              x={m.left + i * barW}
              y={y0 + panelH - h}
              width={Math.max(0.5, barW - 0.5)}
              height={h}
              fill="var(--accent)"
              fillOpacity={chosen ? 0.8 : 0.38}
            />
          );
        })}
      </g>
    );
  }

  const yA = m.top;
  const yB = m.top + panelH + gap;

  return (
    <figure data-capstone="outcome-chart" className="mt-4 overflow-x-auto text-ink">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full max-w-3xl rounded-lg border border-line bg-white"
        role="img"
        aria-label={`Both options' weekly ${unit}, with a line at ${money(limit)}`}
      >
        {panel(yA, aCounts, optA.label, optA.id === recommendedId)}
        {panel(yB, bCounts, optB.label, optB.id === recommendedId)}
        <line
          x1={limitX}
          x2={limitX}
          y1={m.top - 6}
          y2={yB + panelH}
          stroke="var(--ink)"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        <text
          x={Math.min(limitX + 6, W - m.right - 4)}
          y={16}
          fill="currentColor"
          fontSize="11"
        >
          {money(limit)} {unit}
        </text>
        <text x={m.left} y={H - 12} fill="var(--muted)" fontSize="11">
          {money(lo)}
        </text>
        <text x={m.left + innerW} y={H - 12} fill="var(--muted)" fontSize="11" textAnchor="end">
          {money(hi)}
        </text>
      </svg>
      <figcaption className="mt-2 text-sm text-muted">
        Each picture is 10,000 possible weeks. The dashed line is the owner&apos;s floor of{" "}
        {money(limit)} {unit}. Bars to the left of it fall short.
      </figcaption>
    </figure>
  );
}
