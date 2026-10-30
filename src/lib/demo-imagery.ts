/**
 * Local demo photos under /public/demo (downloaded once).
 * Niche: Health + Wellness + Fitness — Abundance Exchange.
 */
export function photoFor(label: string): string {
  const l = label.toLowerCase();

  // Journal / editorial photos (before product SVG matches)
  if (/yoga mat that lasts|choose a yoga/.test(l)) return "/demo/yoga-mat.jpg";
  if (/protein without|plant protein without/.test(l)) return "/demo/protein.jpg";
  if (/desk-day|recovery kit that fits/.test(l)) return "/demo/foam-roller.jpg";

  // Gym accessories + products (specific first)
  if (/lifting strap|deadlift strap/.test(l)) return "/demo/lifting-straps.jpg";
  if (/wrist wrap/.test(l)) return "/demo/wrist-wraps.jpg";
  if (/gym glove|lifting glove/.test(l)) return "/demo/gym-gloves.jpg";
  if (/weight belt|lifting belt/.test(l)) return "/demo/weight-belt.jpg";
  if (/ab roller|ab wheel/.test(l)) return "/demo/ab-roller.jpg";
  if (/shaker|protein shaker/.test(l)) return "/demo/shaker.jpg";
  if (/knee sleeve/.test(l)) return "/demo/knee-sleeves.jpg";
  if (/pull-?up band|assist band/.test(l)) return "/demo/pullup-band.jpg";
  if (/yoga mat|cork mat/.test(l)) return "/demo/yoga-mat.jpg";
  if (/resistance band|bands/.test(l)) return "/demo/bands.jpg";
  if (/adjustable dumbbell|dumbbell/.test(l)) return "/demo/dumbbells.jpg";
  if (/kettlebell/.test(l)) return "/demo/kettlebell.jpg";
  if (/jump rope|skipping/.test(l)) return "/demo/jump-rope.jpg";
  if (/foam roller/.test(l)) return "/demo/foam-roller.jpg";
  if (/massage gun|percussion/.test(l)) return "/demo/massage-gun.jpg";
  if (/protein powder|whey|plant protein|creatine/.test(l)) return "/demo/protein.jpg";
  if (/collagen|greens powder|superfood|greens|pre-?workout/.test(l)) return "/demo/greens.jpg";
  if (/vitamin|multivitamin|supplement jar|electrolyte/.test(l)) return "/demo/vitamins.jpg";
  if (/herbal tea|wellness tea|tea blend|tea/.test(l)) return "/demo/tea.jpg";
  if (/essential oil|aromatherapy|oil roller/.test(l)) return "/demo/oils.jpg";
  if (/meditation cushion|zabuton|bolster|cushion/.test(l)) return "/demo/cushion-yoga.jpg";
  if (/water bottle|insulated|bottle/.test(l)) return "/demo/bottle.jpg";
  if (/training shorts|shorts/.test(l)) return "/demo/shorts.jpg";
  if (/sports bra|compression|activewear|leggings/.test(l)) return "/demo/activewear.jpg";
  if (/magnesium|sleep sachet|sleep/.test(l)) return "/demo/sleep.jpg";
  if (/recovery kit|roller/.test(l)) return "/demo/recovery.jpg";
  if (/journal|gratitude|habit tracker/.test(l)) return "/demo/journal.jpg";
  if (/hero|marketplace|shop|abundance|gym/.test(l)) return "/demo/hero.jpg";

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

  return "/demo/fitness.jpg";
}
