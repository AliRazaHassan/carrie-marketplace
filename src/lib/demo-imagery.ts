/**
 * Local demo photos under /public/demo (downloaded once).
 * Serves from this site so images work without Unsplash CDN access.
 */
export function photoFor(label: string): string {
  const l = label.toLowerCase();

  if (/speckled stoneware mug|(^| )mug( |$)/.test(l) && !/bath|body|logo|banner/.test(l)) return "/demo/mug.jpg";
  if (/nesting serving bowls|bowl/.test(l) && !/logo|banner/.test(l)) return "/demo/bowls.jpg";
  if (/hanging planter|planter|plant/.test(l) && !/logo|banner/.test(l)) return "/demo/planter.jpg";
  if (/bud vase|vase/.test(l)) return "/demo/vase.jpg";
  if (/washed linen tea towels|tea towel|towel/.test(l)) return "/demo/towels.jpg";
  if (/merino throw|throw|blanket/.test(l)) return "/demo/throw.jpg";
  if (/linen cushion|cushion/.test(l)) return "/demo/cushion.jpg";
  if (/sea salt.*soap|sage soap|(^| )soap/.test(l)) return "/demo/soap.jpg";
  if (/lavender bath soak|bath soak|soak/.test(l)) return "/demo/soak.jpg";
  if (/beeswax hand balm|balm/.test(l)) return "/demo/balm.jpg";
  if (/letterpress notebook|notebook/.test(l)) return "/demo/notebook.jpg";
  if (/botanical art print|botanical|art print/.test(l)) return "/demo/print.jpg";
  if (/thank you card|card set|card/.test(l)) return "/demo/cards.jpg";
  if (/desk calendar|calendar/.test(l)) return "/demo/calendar.jpg";

  if (/home\s*&\s*living|home living/.test(l)) return "/demo/home.jpg";
  if (/jewelry|jewellery/.test(l)) return "/demo/jewelry.jpg";
  if (/bath\s*&\s*body|bath body/.test(l)) return "/demo/bath.jpg";
  if (/stationer/.test(l)) return "/demo/stationery.jpg";
  if (/art\s*&\s*prints|art prints/.test(l)) return "/demo/art.jpg";
  if (/ceramics/.test(l)) return "/demo/ceramics.jpg";
  if (/textiles/.test(l)) return "/demo/textiles.jpg";

  if (/juniper.*logo/.test(l)) return "/demo/juniper-logo.jpg";
  if (/northwind.*logo/.test(l)) return "/demo/northwind-logo.jpg";
  if (/saltmarsh.*logo/.test(l)) return "/demo/saltmarsh-logo.jpg";
  if (/paper fox.*logo/.test(l)) return "/demo/paperfox-logo.jpg";
  if (/juniper.*(banner|shop)/.test(l) || /juniper clay/.test(l)) return "/demo/juniper-banner.jpg";
  if (/northwind.*(banner|shop)/.test(l) || /northwind textiles/.test(l)) return "/demo/northwind-banner.jpg";
  if (/saltmarsh.*(banner|shop)/.test(l) || /saltmarsh apothecary/.test(l)) return "/demo/saltmarsh-banner.jpg";
  if (/paper fox.*(banner|shop)/.test(l) || /paper fox press/.test(l)) return "/demo/paperfox-banner.jpg";

  if (/hero|marketplace|shop/.test(l)) return "/demo/hero.jpg";
  return "/demo/hero.jpg";
}
