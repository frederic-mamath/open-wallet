import type { Budget } from "@open-wallet/shared";
import {
  ResponsiveContainer,
  Sankey,
  type SankeyLinkProps,
  type SankeyNodeProps,
  Tooltip,
} from "recharts";
import { formatMonthly } from "@/lib/format";

type Role = "income" | "spending" | "good" | "critical";
type Side = "left" | "middle" | "right";

interface ChartNode {
  name: string;
  yearlyMinor: number;
  role: Role;
  side: Side;
}

const LABEL_WIDTH = 116;
const MAX_LABEL_LENGTH = 15;

/** Money sources on the left, everything they pay for on the right, the total in between. */
function toFlow({ incomes, categories, leftYearly, incomeYearly, spendingYearly }: Budget) {
  const sources: ChartNode[] = incomes.map(({ name, yearlyMinor }) => ({
    name,
    yearlyMinor,
    role: "income",
    side: "left",
  }));
  const uses: ChartNode[] = categories.map(({ category, yearlyMinor }) => ({
    name: category,
    yearlyMinor,
    role: "spending",
    side: "right",
  }));
  if (leftYearly > 0) {
    uses.unshift({ name: "Left over", yearlyMinor: leftYearly, role: "good", side: "right" });
  }
  if (leftYearly < 0) {
    sources.push({ name: "Shortfall", yearlyMinor: -leftYearly, role: "critical", side: "left" });
  }
  const total: ChartNode =
    leftYearly < 0
      ? { name: "Spending", yearlyMinor: spendingYearly, role: "spending", side: "middle" }
      : { name: "Income", yearlyMinor: incomeYearly, role: "income", side: "middle" };

  const nodes = [...sources, total, ...uses];
  const hub = sources.length;
  const links = nodes.flatMap(({ yearlyMinor, side }, index) => {
    if (side === "left") return [{ source: index, target: hub, value: yearlyMinor }];
    if (side === "right") return [{ source: hub, target: index, value: yearlyMinor }];
    return [];
  });
  return { nodes, links, rows: Math.max(sources.length, uses.length) };
}

const color = (role: Role) => `var(--chart-${role})`;
const shorten = (name: string) =>
  name.length > MAX_LABEL_LENGTH ? `${name.slice(0, MAX_LABEL_LENGTH - 1).trimEnd()}…` : name;

export function BudgetChart({ budget }: { budget: Budget }) {
  const { currency } = budget;
  const { nodes, links, rows } = toFlow(budget);

  function renderNode({ x, y, width, height, payload }: SankeyNodeProps) {
    const node = payload as unknown as ChartNode;
    const middle = node.side === "middle";
    const labelX = { left: x - 8, middle: x + width / 2, right: x + width + 8 }[node.side];
    const anchor = { left: "end", middle: "middle", right: "start" }[node.side] as
      | "end"
      | "middle"
      | "start";
    const labelY = middle ? y - 24 : y + height / 2 - 4;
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
          {shorten(node.name)}
          <tspan x={labelX} dy={16} fill="var(--muted-foreground)" fontSize={12}>
            {formatMonthly(node.yearlyMinor, currency)}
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
    <div aria-hidden="true" style={{ height: Math.max(300, 140 + rows * 52) }}>
      <ResponsiveContainer width="100%" height="100%">
        <Sankey
          data={{ nodes, links }}
          accessibilityLayer={false}
          sort={false}
          nodeWidth={10}
          nodePadding={32}
          margin={{ top: 48, bottom: 20, left: LABEL_WIDTH, right: LABEL_WIDTH }}
          node={renderNode}
          link={renderLink}
        >
          <Tooltip content={<FlowTooltip budget={budget} />} />
        </Sankey>
      </ResponsiveContainer>
    </div>
  );
}

interface TooltipProps {
  budget: Budget;
  active?: boolean;
  payload?: {
    payload?: { payload?: Partial<ChartNode> & { source?: ChartNode; target?: ChartNode } };
  }[];
}

function FlowTooltip({ budget, active, payload }: TooltipProps) {
  const item = payload?.[0]?.payload?.payload;
  if (!active || !item) return null;
  // Every ribbon belongs to its outer node; the middle only holds the total.
  const node = item.source?.side === "left" ? item.source : (item.target ?? item);
  if (node.yearlyMinor === undefined) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold tabular-nums">
        {formatMonthly(node.yearlyMinor, budget.currency)} per month
      </p>
      <p className="text-muted-foreground">{node.name}</p>
    </div>
  );
}
