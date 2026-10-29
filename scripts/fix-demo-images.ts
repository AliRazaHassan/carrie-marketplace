/**
 * Rewrites demo product/vendor image URLs to working stock photos.
 * Safe to re-run. Does not touch real uploaded vendor images under /uploads/vendors/.
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { photoFor } from "@/lib/demo-imagery";

async function main() {
  const products = await db.product.findMany({ select: { id: true, title: true, images: { select: { id: true, url: true } } } });
  let productUpdates = 0;
  for (const p of products) {
    const url = photoFor(p.title);
    if (p.images.length === 0) {
      await db.productImage.create({ data: { productId: p.id, url, alt: p.title, sortOrder: 0 } });
      productUpdates++;
      console.log(`+ image for ${p.title}`);
      continue;
    }
    for (const image of p.images) {
      if (image.url !== url) {
        await db.productImage.update({ where: { id: image.id }, data: { url, alt: p.title } });
        productUpdates++;
        console.log(`~ ${p.title} -> ${url}`);
      }
    }
  }

  const vendors = await db.vendor.findMany({ select: { id: true, name: true, logoUrl: true, bannerUrl: true } });
  let vendorUpdates = 0;
  for (const v of vendors) {
    const logo = photoFor(`${v.name} logo`);
    const banner = photoFor(`${v.name} shop banner`);
    await db.vendor.update({ where: { id: v.id }, data: { logoUrl: logo, bannerUrl: banner } });
    vendorUpdates++;
    console.log(`~ vendor ${v.name}`);
  }

  const categories = await db.category.findMany({ where: { parentId: null }, select: { id: true, name: true, imageUrl: true } });
  for (const c of categories) {
    const url = photoFor(c.name);
    if (c.imageUrl !== url) {
      await db.category.update({ where: { id: c.id }, data: { imageUrl: url } });
      console.log(`~ category ${c.name}`);
    }
  }

  console.log(`Done. product image writes=${productUpdates}, vendors=${vendorUpdates}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
