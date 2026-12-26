import { CupSoda, Milk, Package, Snowflake, Wheat, type LucideProps } from "lucide-react";

// Layer code (BK, TP, FR, FT, JC) -> icon for the product line.
const ICONS: Record<string, React.ComponentType<LucideProps>> = {
  BK: Wheat,
  TP: Milk,
  FR: Snowflake,
  FT: CupSoda,
  JC: CupSoda,
  JU: CupSoda,
};

export function productCode(layer: string, code?: string | null) {
  return (code || layer.split("_").pop() || "").toUpperCase();
}

export function ProductIcon({ code, ...props }: { code: string } & LucideProps) {
  const Icon = ICONS[code] ?? Package;
  return <Icon {...props} />;
}
