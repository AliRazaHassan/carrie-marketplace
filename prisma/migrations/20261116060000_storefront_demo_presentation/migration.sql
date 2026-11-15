-- Refresh the known demo records and the previous stock homepage copy.
UPDATE `ProductImage` AS image
JOIN `Product` AS product ON product.id = image.productId
JOIN `Vendor` AS vendor ON vendor.id = product.vendorId
JOIN `User` AS owner ON owner.id = vendor.ownerId
SET image.url = '/demo/neck-massager.jpg', image.alt = product.title
WHERE owner.email = 'maya@lotus-breath.example.com'
  AND product.title = 'Neck & Shoulder Massager'
  AND image.url IN ('/demo/wellness.jpg', '/demo/recovery.jpg');

UPDATE `Category`
SET imageUrl = CASE slug
  WHEN 'fitness-equipment' THEN '/demo/fitness.jpg'
  WHEN 'wellness-essentials' THEN '/demo/wellness.jpg'
END
WHERE slug IN ('fitness-equipment', 'wellness-essentials')
  AND imageUrl = '/demo/hero.jpg';

UPDATE `MarketplaceSettings`
SET heroHeadline = 'Fitness, recovery & everyday wellness'
WHERE heroHeadline = 'Feel better. Move better. Shop bestsellers.';

UPDATE `MarketplaceSettings`
SET heroSubheadline = 'Shop fitness and wellness gear from independent brands in one checkout.'
WHERE heroSubheadline = 'Recovery tools, home fitness and daily wellness picks that shoppers actually reorder — from reviewed independent brands.';
