/**
 * Downloads Unsplash stock photos into public/demo for the Health + Wellness + Fitness niche.
 * Run: npx tsx scripts/fill-demo-images.ts
 */
import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import path from "node:path";

const DIR = path.join(process.cwd(), "public", "demo");

/** Stable Unsplash source URLs — each file must use a unique photo id (no duplicates). */
const FILES: Record<string, string> = {
  "hero.jpg": "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=1600&q=80",
  "yoga-mat.jpg": "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?auto=format&fit=crop&w=1200&q=80",
  "bands.jpg": "https://images.unsplash.com/photo-1598289431512-b97b0917affc?auto=format&fit=crop&w=1200&q=80",
  "dumbbells.jpg": "https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?auto=format&fit=crop&w=1200&q=80",
  "kettlebell.jpg": "https://images.unsplash.com/photo-1434608519344-49d77a699e1d?auto=format&fit=crop&w=1200&q=80",
  "jump-rope.jpg": "https://images.unsplash.com/photo-1434682881908-b43d0467b798?auto=format&fit=crop&w=1200&q=80",
  "foam-roller.jpg": "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=1200&q=80",
  "massage-gun.jpg": "https://images.unsplash.com/photo-1599058917212-d750089bc07e?auto=format&fit=crop&w=1200&q=80",
  "protein.jpg": "https://images.unsplash.com/photo-1593095948071-474c5cc2989d?auto=format&fit=crop&w=1200&q=80",
  "greens.jpg": "https://images.unsplash.com/photo-1610348725531-843dff563e2c?auto=format&fit=crop&w=1200&q=80",
  "vitamins.jpg": "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=1200&q=80",
  "tea.jpg": "https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=1200&q=80",
  "oils.jpg": "https://images.unsplash.com/photo-1596755389378-c31d21fd1273?auto=format&fit=crop&w=1200&q=80",
  "cushion-yoga.jpg": "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1200&q=80",
  "bottle.jpg": "https://images.unsplash.com/photo-1523362628745-0c100150b504?auto=format&fit=crop&w=1200&q=80",
  "activewear.jpg": "https://images.unsplash.com/photo-1518310383802-640c2de311b2?auto=format&fit=crop&w=1200&q=80",
  "sports-bra.jpg": "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?auto=format&fit=crop&w=1200&q=80",
  "recovery.jpg": "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=1200&q=80",
  "journal.jpg": "https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=1200&q=80",
  "fitness.jpg": "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80",
  "nutrition.jpg": "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1200&q=80",
  "yoga.jpg": "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1200&q=80",
  "wellness.jpg": "https://images.unsplash.com/photo-1545205597-3d9d02c29597?auto=format&fit=crop&w=1200&q=80",
  "shorts.jpg": "https://images.unsplash.com/photo-1483721310020-03333e577078?auto=format&fit=crop&w=1200&q=80",
  "sleep.jpg": "https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80",
  "peak-logo.jpg": "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=400&q=80",
  "vital-logo.jpg": "https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=400&q=80",
  "lotus-logo.jpg": "https://images.unsplash.com/photo-1545389336-cf090694435e?auto=format&fit=crop&w=400&q=80",
  "restore-logo.jpg": "https://images.unsplash.com/photo-1519823551278-64ac92734fb1?auto=format&fit=crop&w=400&q=80",
  "peak-banner.jpg": "https://images.unsplash.com/photo-1571902943202-507ec2618e8f?auto=format&fit=crop&w=1600&q=80",
  "vital-banner.jpg": "https://images.unsplash.com/photo-1505576399279-565b52d4ac71?auto=format&fit=crop&w=1600&q=80",
  "lotus-banner.jpg": "https://images.unsplash.com/photo-1599901860904-17e6ed7083a0?auto=format&fit=crop&w=1600&q=80",
  "restore-banner.jpg": "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1600&q=80",
};

async function download(file: string, url: string) {
  const dest = path.join(DIR, file);
  const res = await fetch(url, { headers: { "User-Agent": "abundance-exchange-demo/1.0" } });
  if (!res.ok || !res.body) throw new Error(`${file}: HTTP ${res.status}`);
  // @ts-expect-error Node fetch body is a web stream compatible with pipeline in Node 20+
  await pipeline(res.body, createWriteStream(dest));
  console.log("ok", file);
}

async function main() {
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });
  for (const [file, url] of Object.entries(FILES)) {
    try {
      await download(file, url);
    } catch (e) {
      console.warn("fail", file, e instanceof Error ? e.message : e);
    }
  }
}

main();
