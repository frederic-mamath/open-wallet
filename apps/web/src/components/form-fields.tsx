import { toAmountInput } from "@open-wallet/shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CategoryFieldProps {
  suggestions: string[];
  value?: string;
  readOnly?: boolean;
}

export function CategoryField({ suggestions, value, readOnly }: CategoryFieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="category">Category</Label>
      <Input
        id="category"
        name="category"
        list={readOnly ? undefined : "categories"}
        maxLength={50}
        autoComplete="off"
        defaultValue={value}
        readOnly={readOnly}
        aria-describedby={readOnly ? undefined : "category-hint"}
        required
      />
      {!readOnly && (
        <>
          <datalist id="categories">
            {[...new Set(suggestions)].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <p id="category-hint" className="text-sm text-muted-foreground">
            Pick one or type your own.
          </p>
        </>
      )}
    </div>
  );
}

interface MoneyFieldsProps {
  label?: string;
  value?: { amountMinor: number; currency: string };
  currencyReadOnly?: boolean;
}

/** Fields named "amount" and "currency". Read them with `readMoney`. */
export function MoneyFields({ label = "Amount", value, currencyReadOnly }: MoneyFieldsProps) {
  return (
    <div className="grid grid-cols-[1fr_5rem] gap-3">
      <div className="grid gap-2">
        <Label htmlFor="amount">{label}</Label>
        <Input
          id="amount"
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={value && toAmountInput(value.amountMinor, value.currency)}
          required
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="currency">Currency</Label>
        <Input
          id="currency"
          name="currency"
          defaultValue={value?.currency ?? "EUR"}
          maxLength={3}
          readOnly={currencyReadOnly}
          required
        />
      </div>
    </div>
  );
}
