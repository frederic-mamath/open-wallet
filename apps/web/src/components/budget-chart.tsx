import { formatMoney } from "@open-wallet/shared";
import {
  ResponsiveContainer,
  Sankey,
  type SankeyLinkProps,
  type SankeyNodeProps,
  Tooltip,
} from "recharts";
import type { Flow } from "@/lib/flows";

type Role = "income" | "spending" | "saving" | "good" | "critical";
type Side = "left" | "middle" | "right";

interface ChartNode {
  name: string;
  minor: number;
  role: Role;
  side: Side;
}

const LABEL_WIDTH = 116;
const LINE_HEIGHT = 16;
/** Room for one line of a label, keeping clear of the chart's edge. */
const LINE_WIDTH = LABEL_WIDTH - 12;

/** Roughly how wide text is at the label's size. Capitals take more room, so length won't do. */
function widthOf(text: string): number {
  let width = 0;
  for (const char of text) {
    if ("iljtfrI.,:;'|!()- ".includes(char)) width += 4.5;
    else if ("mwMW@".includes(char)) width += 11.5;
    else if (char !== char.toLowerCase()) width += 9.5;
    else width += 7.5;
  }
  return width;
}

function cut(text: string): string {
  if (widthOf(text) <= LINE_WIDTH) return text;
  let kept = text;
  while (kept && widthOf(`${kept}…`) > LINE_WIDTH) kept = kept.slice(0, -1);
  return `${kept.trimEnd()}…`;
}

/** Money sources on the left, everything they pay for on the right, the total in between. */
function toChart({ sources, uses, left }: Flow) {
  const positive = <Item extends { minor: number }>(items: Item[]) =>
    items.filter(({ minor }) => minor > 0);
  const from: ChartNode[] = positive(sources).map((source) => ({
    ...source,
    role: "income",
    side: "left",
  }));
  const to: ChartNode[] = positive(uses).map((use) => ({ ...use, side: "right" }));
  if (left > 0) to.unshift({ name: "Left over", minor: left, role: "good", side: "right" });
  if (left < 0) from.push({ name: "Shortfall", minor: -left, role: "critical", side: "left" });
  const sum = (nodes: ChartNode[]) => nodes.reduce((all, { minor }) => all + minor, 0);
  const total: ChartNode =
    left < 0
      ? {
          name: to.some(({ role }) => role === "saving") ? "Money out" : "Spending",
          minor: sum(to),
          role: "spending",
          side: "middle",
        }
      : { name: "Income", minor: sum(from), role: "income", side: "middle" };

  const nodes = [...from, total, ...to];
  const hub = from.length;
  const links = nodes.flatMap(({ minor, side }, index) => {
    if (side === "left") return [{ source: index, target: hub, value: minor }];
    if (side === "right") return [{ source: hub, target: index, value: minor }];
    return [];
  });
  return { nodes, links, rows: Math.max(from.length, to.length) };
}

const color = (role: Role) => `var(--chart-${role})`;

/** A long name takes two lines, and is only cut short if that still isn't enough. */
function wrap(name: string): string[] {
  if (widthOf(name) <= LINE_WIDTH) return [name];
  const words = name.split(" ");
  let first = "";
  while (words[0] !== undefined && widthOf(`${first} ${words[0]}`.trim()) <= LINE_WIDTH) {
    first = `${first} ${words.shift()}`.trim();
  }
  return first ? [first, cut(words.join(" "))] : [cut(name)];
}

interface Props {
  flow: Flow;
  /** Follows an amount in the tooltip, such as "per month". */
  unit: string;
}

export function BudgetChart({ flow, unit }: Props) {
  const { currency } = flow;
  const { nodes, links, rows } = toChart(flow);
  // Two-line names need more room between small neighbours.
  const tall = nodes.some(({ name, side }) => side !== "middle" && wrap(name).length > 1);

  function renderNode({ x, y, width, height, payload }: SankeyNodeProps) {
    const node = payload as unknown as ChartNode;
    const middle = node.side === "middle";
    const lines = middle ? [node.name] : wrap(node.name);
    const labelX = { left: x - 8, middle: x + width / 2, right: x + width + 8 }[node.side];
    const anchor = { left: "end", middle: "middle", right: "start" }[node.side] as
      | "end"
      | "middle"
      | "start";
    const labelY = middle ? y - 24 : y + height / 2 - 4 - ((lines.length - 1) * LINE_HEIGHT) / 2;
    return (
      <g>
        <rect
          x={x}
          y={y}
          width={width}
          height={Math.max(height, 2)}
          rx={2}
          fill={color(node.role)}
        />
        <text x={labelX} y={labelY} textAnchor={anchor} fontSize={13} fill="var(--foreground)">
          {lines.map((line, index) => (
            <tspan key={line} x={labelX} dy={index === 0 ? 0 : LINE_HEIGHT}>
              {line}
            </tspan>
          ))}
          <tspan x={labelX} dy={LINE_HEIGHT} fill="var(--muted-foreground)" fontSize={12}>
            {formatMoney(node.minor, currency)}
          </tspan>
        </text>
      </g>
    );
  }

  function renderLink(link: SankeyLinkProps) {
    const { sourceX, sourceY, sourceControlX, targetX, targetY, targetControlX, linkWidth } = link;
    const source = link.payload.source as unknown as ChartNode;
    const target = link.payload.target as unknown as ChartNode;
    const { role } = source.side === "left" ? source : target;
    // A filled shape, not a thick line: thick curves bulge when the chart is narrow.
    const half = Math.max(linkWidth, 1) / 2;
    const top = `M${sourceX},${sourceY - half} C${sourceControlX},${sourceY - half} ${targetControlX},${targetY - half} ${targetX},${targetY - half}`;
    const bottom = `L${targetX},${targetY + half} C${targetControlX},${targetY + half} ${sourceControlX},${sourceY + half} ${sourceX},${sourceY + half}Z`;
    return (
      <path
        className="opacity-30 transition-opacity hover:opacity-50"
        d={`${top} ${bottom}`}
        fill={color(role)}
      />
    );
  }

  return (
    // The table under the chart carries the same numbers for screen readers.
    <div aria-hidden="true" style={{ height: Math.max(300, 140 + rows * (tall ? 66 : 52)) }}>
      <ResponsiveContainer width="100%" height="100%">
        <Sankey
          data={{ nodes, links }}
          accessibilityLayer={false}
          sort={false}
          nodeWidth={10}
          nodePadding={tall ? 46 : 32}
          margin={{ top: 48, bottom: tall ? 28 : 20, left: LABEL_WIDTH, right: LABEL_WIDTH }}
          node={renderNode}
          link={renderLink}
        >
          <Tooltip content={<FlowTooltip currency={currency} unit={unit} />} />
        </Sankey>
      </ResponsiveContainer>
    </div>
  );
}

interface TooltipProps {
  currency: string;
  unit: string;
  active?: boolean;
  payload?: {
    payload?: { payload?: Partial<ChartNode> & { source?: ChartNode; target?: ChartNode } };
  }[];
}

function FlowTooltip({ currency, unit, active, payload }: TooltipProps) {
  const item = payload?.[0]?.payload?.payload;
  if (!active || !item) return null;
  // Every ribbon belongs to its outer node; the middle only holds the total.
  const node = item.source?.side === "left" ? item.source : (item.target ?? item);
  if (node.minor === undefined) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold tabular-nums">
        {formatMoney(node.minor, currency)} {unit}
      </p>
      <p className="text-muted-foreground">{node.name}</p>
    </div>
  );
}
