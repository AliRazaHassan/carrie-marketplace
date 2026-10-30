/**
 * Local demo photos under /public/demo (downloaded once).
 * Niche: Health + Wellness + Fitness — Abundance Exchange.
 */
export function photoFor(label: string): string {
  const l = label.toLowerCase();

  // Products (specific first)
  if (/yoga mat|cork mat/.test(l)) return "/demo/products/yoga-mat.svg";
  if (/resistance band|bands/.test(l)) return "/demo/products/bands.svg";
  if (/adjustable dumbbell|dumbbell/.test(l)) return "/demo/products/dumbbells.svg";
  if (/kettlebell/.test(l)) return "/demo/products/kettlebell.svg";
  if (/jump rope|skipping/.test(l)) return "/demo/products/jump-rope.svg";
  if (/foam roller/.test(l)) return "/demo/products/foam-roller.svg";
  if (/massage gun|percussion/.test(l)) return "/demo/products/massage-gun.svg";
  if (/protein powder|whey|plant protein/.test(l)) return "/demo/products/protein.svg";
  if (/collagen|greens powder|superfood|greens/.test(l)) return "/demo/products/greens.svg";
  if (/vitamin|multivitamin|supplement jar/.test(l)) return "/demo/products/vitamins.svg";
  if (/herbal tea|wellness tea|tea blend|tea/.test(l)) return "/demo/products/tea.svg";
  if (/essential oil|aromatherapy|oil roller/.test(l)) return "/demo/products/oils.svg";
  if (/meditation cushion|zabuton|bolster|cushion/.test(l)) return "/demo/products/cushion-yoga.svg";
  if (/water bottle|insulated|bottle/.test(l)) return "/demo/products/bottle.svg";
  if (/training shorts|shorts/.test(l)) return "/demo/products/shorts.svg";
  if (/sports bra|compression|activewear|leggings/.test(l)) return "/demo/activewear.jpg";
  if (/magnesium|sleep sachet|sleep/.test(l)) return "/demo/products/sleep.svg";
  if (/recovery kit|roller/.test(l)) return "/demo/recovery.jpg";
  if (/journal|gratitude|habit tracker/.test(l)) return "/demo/products/journal.svg";

  // Categories
  if (/fitness equipment|equipment/.test(l)) return "/demo/fitness.jpg";
  if (/activewear|apparel/.test(l)) return "/demo/activewear.jpg";
  if (/supplement|nutrition/.test(l)) return "/demo/nutrition.jpg";
  if (/yoga|mindfulness/.test(l)) return "/demo/yoga.jpg";
  if (/recovery|self-?care/.test(l)) return "/demo/recovery.jpg";
  if (/wellness/.test(l)) return "/demo/wellness.jpg";

  // Vendors
  if (/peak form.*logo/.test(l)) return "/demo/peak-logo.jpg";
  if (/vital roots.*logo/.test(l)) return "/demo/vital-logo.jpg";
  if (/lotus breath.*logo/.test(l)) return "/demo/lotus-logo.jpg";
  if (/restore lab.*logo/.test(l)) return "/demo/restore-logo.jpg";
  if (/peak form.*(banner|shop)/.test(l) || /peak form co/.test(l)) return "/demo/peak-banner.jpg";
  if (/vital roots.*(banner|shop)/.test(l) || /vital roots/.test(l)) return "/demo/vital-banner.jpg";
  if (/lotus breath.*(banner|shop)/.test(l) || /lotus breath/.test(l)) return "/demo/lotus-banner.jpg";
  if (/restore lab.*(banner|shop)/.test(l) || /restore lab/.test(l)) return "/demo/restore-banner.jpg";

  if (/hero|marketplace|shop|abundance/.test(l)) return "/demo/hero.jpg";
  return "/demo/fitness.jpg";
}

