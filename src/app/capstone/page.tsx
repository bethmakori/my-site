import { ComingSoon } from "@/components/ComingSoon";
import { OutcomeChart } from "@/components/capstone/OutcomeChart";
import { loadLatest } from "@/lib/capstone-store";
import { simulateAll } from "@/lib/capstone-simulate";
import type { CapstoneProbe } from "@/lib/capstone-helpers";

export const metadata = { title: "Capstone: Live Decision Service" };

export const dynamic = "force-dynamic";

function money(n: number) {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function shortShare(p: number) {
  return `${Math.round(p * 100)} in 100`;
}

function HistoryChart({ probe }: { probe: CapstoneProbe }) {
  const rows = probe.history;
  const demands = rows.map((r) => Number(r.demand));
  const maxD = Math.max(...demands, 1);
  const W = 680;
  const H = 180;
  const m = { top: 16, right: 16, bottom: 32, left: 36 };
  const innerW = W - m.left - m.right;
  const innerH = H - m.top - m.bottom;
  const gap = 8;
  const barW = (innerW - gap * (demands.length - 1)) / demands.length;

  return (
    <figure
      data-capstone="all-data-chart"
      data-points={rows.length}
      className="mt-4 overflow-x-auto"
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full max-w-3xl rounded-lg border border-line bg-white"
        role="img"
        aria-label={`Past daily demand for ${String(probe.scenario.params.item)}`}
      >
        {demands.map((d, i) => {
          const h = (d / maxD) * innerH;
          const x = m.left + i * (barW + gap);
          return (
            <g key={i}>
              <rect
                x={x}
                y={m.top + innerH - h}
                width={barW}
                height={h}
                fill="var(--accent)"
                fillOpacity="0.7"
              />
              <text
                x={x + barW / 2}
                y={H - 12}
                textAnchor="middle"
                fill="var(--muted)"
                fontSize="11"
              >
                {String(rows[i].day)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-sm text-muted">
        Each bar is one past day of customer demand ({rows.length} days).
      </figcaption>
    </figure>
  );
}

/** Short names inside the boxes. Edit these words. The list under the drawing uses each node's full sentence. */
const BOX_NAME: Record<string, string> = {
  "avg-demand": "Average daily demand",
  demand: "One day's demand",
  "profit-qty-75": "Profit, 75 a day",
  "profit-qty-91": "Profit, 91 a day",
};

function RecipeDag({ probe }: { probe: CapstoneProbe }) {
  const nodes = probe.dag.nodes;
  const writtenOrder = new Map(nodes.map((n, i) => [n.id, i]));
  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  for (const n of nodes) {
    parents.set(n.id, []);
    children.set(n.id, []);
  }
  for (const [from, to] of probe.dag.edges) {
    children.get(from)?.push(to);
    parents.get(to)?.push(from);
  }

  const rows: (typeof nodes)[] = [
    nodes.filter((n) => n.repeat === "once"),
    nodes.filter((n) => n.repeat === "daily" || n.repeat === "weekly"),
    nodes.filter((n) => n.repeat === "result"),
  ];
  const pos = rows.map((row) => new Map(row.map((n, i) => [n.id, i])));

  function median(ids: string[], index: Map<string, number> | undefined) {
    if (!index) return null;
    const values = ids
      .map((id) => index.get(id))
      .filter((v): v is number => v !== undefined)
      .sort((a, b) => a - b);
    if (values.length === 0) return null;
    const mid = (values.length - 1) / 2;
    return (values[Math.floor(mid)] + values[Math.ceil(mid)]) / 2;
  }

  function sortBy(rowIndex: number, neighbor: "parents" | "children") {
    const neighborPos = neighbor === "parents" ? pos[rowIndex - 1] : pos[rowIndex + 1];
    const links = neighbor === "parents" ? parents : children;
    rows[rowIndex].sort((a, b) => {
      const aMed = median(links.get(a.id) ?? [], neighborPos);
      const bMed = median(links.get(b.id) ?? [], neighborPos);
      if (aMed === null && bMed === null) return writtenOrder.get(a.id)! - writtenOrder.get(b.id)!;
      if (aMed === null) return 1;
      if (bMed === null) return -1;
      if (aMed !== bMed) return aMed - bMed;
      return writtenOrder.get(a.id)! - writtenOrder.get(b.id)!;
    });
    pos[rowIndex] = new Map(rows[rowIndex].map((n, i) => [n.id, i]));
  }

  sortBy(1, "parents");
  sortBy(2, "parents");
  sortBy(1, "children");
  sortBy(0, "children");

  const boxW = 168;
  const boxH = 56;
  const gapX = 16;
  const gapY = 48;
  const marginX = 8;
  const marginY = 8;
  const maxCount = Math.max(1, ...rows.map((row) => row.length));
  const W = marginX * 2 + maxCount * boxW + (maxCount - 1) * gapX;
  const H = marginY * 2 + rows.length * boxH + (rows.length - 1) * gapY;

  const placed = new Map<string, { x: number; y: number; n: number }>();
  const ordered: { node: (typeof nodes)[number]; n: number }[] = [];
  let n = 1;
  rows.forEach((row, ri) => {
    const offset = ((maxCount - row.length) * (boxW + gapX)) / 2;
    const y = marginY + ri * (boxH + gapY);
    row.forEach((node, i) => {
      placed.set(node.id, { x: marginX + offset + i * (boxW + gapX), y, n });
      ordered.push({ node, n });
      n += 1;
    });
  });

  function shortName(id: string, plain: string) {
    return BOX_NAME[id] ?? plain.split(".")[0];
  }

  return (
    <figure data-capstone="dag" data-nodes={nodes.length} className="mt-4">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        className="rounded-lg border border-line bg-white"
        role="img"
        aria-label="Recipe: average daily demand, then one day's demand, then weekly profit for each bake quantity"
      >
        <defs>
          <marker id="recipe-arrow" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto">
            <path d="M0,0 L9,4 L0,8 z" fill="var(--ink)" />
          </marker>
        </defs>
        {probe.dag.edges.map(([from, to], i) => {
          const a = placed.get(from);
          const b = placed.get(to);
          if (!a || !b) return null;
          return (
            <line
              key={`${from}-${to}-${i}`}
              x1={a.x + boxW / 2}
              y1={a.y + boxH}
              x2={b.x + boxW / 2}
              y2={b.y}
              stroke="var(--ink)"
              strokeWidth="1.5"
              markerEnd="url(#recipe-arrow)"
            />
          );
        })}
        {ordered.map(({ node, n: num }) => {
          const box = placed.get(node.id)!;
          return (
            <g key={node.id}>
              <rect
                x={box.x}
                y={box.y}
                width={boxW}
                height={boxH}
                rx="8"
                fill="var(--surface)"
                stroke="var(--line)"
              />
              <text
                x={box.x + boxW / 2}
                y={box.y + 22}
                textAnchor="middle"
                fill="currentColor"
                fontSize="14"
                fontWeight="700"
              >
                {num}
              </text>
              <text x={box.x + boxW / 2} y={box.y + 42} textAnchor="middle" fill="currentColor" fontSize="12">
                {shortName(node.id, node.plain)}
              </text>
            </g>
          );
        })}
      </svg>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
        {ordered.map(({ node, n: num }) => (
          <li key={node.id} value={num}>
            {node.plain}
          </li>
        ))}
      </ol>
    </figure>
  );
}

export default async function CapstonePage() {
  const latest = await loadLatest();

  if (!latest) {
    return (
      <ComingSoon
        lane={5}
        title="Capstone: Live Decision Service"
        description=" This is a full advocacy report on a decision domain and I choose inventory as my domain. Built after Lane 5."
      />
    );
  }

  const { probe, answer } = latest;
  const results = simulateAll(probe);
  const chosen = probe.candidates.find((c) => c.id === answer.action) ?? probe.candidates[0];
  const other = probe.candidates.find((c) => c.id !== chosen.id) ?? probe.candidates[1];
  const chosenOut = answer.outcomes[chosen.id];
  const reader = String(probe.scenario.params.reader);
  const unit = String(probe.scenario.params.unit);

  return (
    <main className="mx-auto max-w-3xl px-6 py-14">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">
        Lane 5 · live decision service
      </p>
      <h1 className="mt-3 text-4xl font-bold">
        Bake {chosen.label}: typical {money(chosenOut.typical)} {unit} next week
      </h1>
      {/* TODO(yours): recommendation in the bakery owner's words */}
      <p data-capstone="recommendation" className="mt-4 max-w-prose text-muted">
        In my opinion, I recommend {chosen.label} to {reader}. This is the best option because it has a higher average weekly profit. Additionally, it has a lower chance of falling short of $900, and it is more likely to meet the demand.
      </p>

      <ul className="mt-6 space-y-1 text-lg">
        <li>
          Recommended option:{" "}
          <strong data-capstone="action" className="text-accent">
            {answer.action}
          </strong>
          <span className="text-base text-muted"> ({chosen.label})</span>
        </li>
        <li>
          Typical weekly profit:{" "}
          <strong data-capstone="typical-result" className="text-accent">
            {money(chosenOut.typical)}
          </strong>
        </li>
        <li>
          Chance of falling short of {money(probe.limit.atLeast)}:{" "}
          <strong data-capstone="chance-short" className="text-accent">
            {shortShare(chosenOut.chanceShort)}
          </strong>
        </li>
      </ul>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">The decision</h2>
        {/* TODO(yours): restate the choice and the $900 / 1-in-10 rule */}
        <p className="mt-2 max-w-prose text-muted"> The bakery wants to know how many loaves that they should to bake for the next week. </p>
        <p className="mt-2 max-w-prose text-muted">{probe.scenario.narrative}</p>
        <p className="mt-2 text-sm text-muted">{probe.limit.plain}</p>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">What the past days show</h2>
        {/* TODO(yours): what those days are, and that they are not next week */}
        <p className="mt-2 max-w-prose text-muted">This shows the daily average demand for the item. Also, these days are not for the next week.</p>
        <HistoryChart probe={probe} />
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">How the two options compare</h2>
        {/* TODO(yours): safer vs bigger typical week */}
        <p className="mt-2 max-w-prose text-muted">As you can see in the infographic below, my recommended option has a higher average weekly profit. It also has a lower chance of falling short of $900. Additionally, it is more likely to meet the demand.</p>
        <ul className="mt-3 space-y-2 text-muted">
          {probe.candidates.map((c) => {
            const o = answer.outcomes[c.id];
            return (
              <li key={c.id}>
                <strong className="text-ink">{c.label}</strong>: typical {money(o.typical)}, likely{" "}
                {money(o.low)} to {money(o.high)}, short {shortShare(o.chanceShort)}
              </li>
            );
          })}
        </ul>
        {results ? (
          <OutcomeChart probe={probe} results={results} recommendedId={answer.action} />
        ) : null}
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">The recipe</h2>
        {/* TODO(yours): average once, then each day, then profit */}
        <ul className="mt-2 max-w-prose list-disc space-y-1 pl-5 text-muted">
          <li>The recipe calculates the average daily demand for the item.</li>
          <li>It calculates the average weekly profit for each bake quantity.</li>
          <li>It calculates the chance of falling short of $900 for each bake quantity.</li>
        </ul>
        <RecipeDag probe={probe} />
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold">How sure we can be</h2>
        {/* TODO(yours): rewrite; must include a number */}
        <p data-capstone="uncertainty" className="mt-2 max-w-prose text-muted">
          I am {Math.round(answer.chanceActionBeatsOther * 100)}% sure that the recommended option will come out ahead of {other.label} in 100 simulated weeks.
          {other.label} in {Math.round(answer.chanceActionBeatsOther * 100)} of 100 simulated weeks.
        </p>
      </section>
    </main>
  );
}
