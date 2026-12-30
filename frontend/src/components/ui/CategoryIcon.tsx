import {
  Building2,
  Droplets,
  Flame,
  ReceiptText,
  Shield,
  Smartphone,
  Wifi,
  Zap,
} from "lucide-react";

const iconFor = (category: string) => {
  const c = category.toLowerCase();
  if (c.includes("electric") || c.includes("power")) return Zap;
  if (c.includes("water")) return Droplets;
  if (c.includes("broadband") || c.includes("internet") || c.includes("fiber") || c.includes("wifi"))
    return Wifi;
  if (c.includes("mobile") || c.includes("phone") || c.includes("telecom"))
    return Smartphone;
  if (c.includes("gas") || c.includes("fuel")) return Flame;
  if (c.includes("insur")) return Shield;
  if (c.includes("maint") || c.includes("rent") || c.includes("society") || c.includes("housing"))
    return Building2;
  return ReceiptText;
};

export function CategoryIcon({ category }: { category: string }) {
  const Icon = iconFor(category);
  return (
    <span className="hp-cat-icon" aria-hidden="true">
      <Icon />
    </span>
  );
}
