import { type Frequency, formatMoney, type RecurringInput } from "@open-wallet/shared";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";

const perPeriod: Record<Frequency, string> = {
  weekly: "per week",
  monthly: "per month",
  quarterly: "every 3 months",
  yearly: "per year",
};

interface Props<Item> {
  items: Item[];
  onEdit: (item: Item) => void;
  /** Called once the user has confirmed. */
  onRemove: (item: Item) => void;
}

export function RecurringList<Item extends RecurringInput & { id: string }>(props: Props<Item>) {
  const { items, onEdit, onRemove } = props;
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-1 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate">{item.name}</p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {formatMoney(item.amountMinor, item.currency)} {perPeriod[item.frequency]}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Edit ${item.name}`}
            onClick={() => onEdit(item)}
          >
            <PencilIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Delete ${item.name}`}
            onClick={() => {
              if (window.confirm(`Delete ${item.name}? This can't be undone.`)) onRemove(item);
            }}
          >
            <Trash2Icon />
          </Button>
        </li>
      ))}
    </ul>
  );
}
