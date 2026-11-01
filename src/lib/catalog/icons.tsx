import { Bandage, Brush, Camera, Crown, Droplet, Eye, Flower2, Gem, Hand, Palette, Scissors, ScissorsLineDashed, Smile, Sparkles, Sprout, Star, Syringe, UserRound, WandSparkles, Waves, Wind, type LucideIcon } from "lucide-react";

/** Allow-list of icons an admin can pick for a service category or a service (stored by name). */
export const CATEGORY_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  scissors: { icon: Scissors, label: "قیچی" },
  sparkles: { icon: Sparkles, label: "درخشش" },
  brush: { icon: Brush, label: "براش" },
  palette: { icon: Palette, label: "رنگ" },
  droplet: { icon: Droplet, label: "قطره" },
  wind: { icon: Wind, label: "سشوار" },
  hand: { icon: Hand, label: "دست و ناخن" },
  flower: { icon: Flower2, label: "گل" },
  gem: { icon: Gem, label: "جواهر" },
  crown: { icon: Crown, label: "تاج" },
  smile: { icon: Smile, label: "پوست" },
  star: { icon: Star, label: "ستاره" },
  wand: { icon: WandSparkles, label: "مدل فشن" },
  eye: { icon: Eye, label: "ابرو و چشم" },
  user: { icon: UserRound, label: "پروتز / چهره" },
  camera: { icon: Camera, label: "ژورنالی" },
  beard: { icon: ScissorsLineDashed, label: "ریش و خط" },
  waves: { icon: Waves, label: "فر مو" },
  sprout: { icon: Sprout, label: "ترمیم / رشد" },
  bandage: { icon: Bandage, label: "مراقبت و درمان" },
  syringe: { icon: Syringe, label: "بوتاکس / تزریق" },
};
export const CATEGORY_ICON_NAMES = Object.keys(CATEGORY_ICONS);

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = (CATEGORY_ICONS[name] ?? CATEGORY_ICONS.scissors).icon;
  return <Icon className={className} aria-hidden />;
}
