# OVL111 product artwork mapping

> **Release note:** The artwork described in this file is AI-generated and is **not included** in this source release. This file is kept only to document how product IDs map to image filenames. See the README, "Artwork".

The frontend selects local artwork by Product ID in `src/data/productArtwork.ts`. The API remains the source of truth for product names, descriptions, markets, rarity, prices, creators, owners, and listing status. This artwork pass did not write to the database.

| Product ID | Product | Reviewed source | Local artwork |
| --- | --- | --- | --- |
| OVL-001 | The Moonwell Compass | `03_45_13-1.png` | `ovl-001.jpg` |
| OVL-002 | Emberglass Crown | labeled catalog collage, top row column 2 | `ovl-002.jpg` |
| OVL-003 | Whispering Atlas | labeled catalog collage, top row column 3 | `ovl-003.jpg` |
| OVL-004 | Starfall Blade | labeled catalog collage, top row column 4 | `ovl-004.jpg` |
| OVL-005 | Lantern of Lost Dreams | labeled catalog collage, top row column 5 | `ovl-005.jpg` |
| OVL-006 | Clockwork Oracle | labeled catalog collage, bottom row column 1 | `ovl-006.jpg` |
| OVL-007 | Sunken Library Key | labeled catalog collage, bottom row column 2 | `ovl-007.jpg` |
| OVL-008 | Aether Telegraph | labeled catalog collage, bottom row column 3 | `ovl-008.jpg` |
| OVL-009 | The Unwritten Treaty | labeled catalog collage, bottom row column 4 | `ovl-009.jpg` |
| OVL-010 | Eclipse Pocket Watch | `03_45_14-2.png` | `ovl-010.jpg` |
| OVL-011 | Nebula Seed | `03_45_15-3.png` | `ovl-011.jpg` |
| OVL-012 | Voidwalker Beacon | no matching artwork supplied | original `ovl-012.svg` |
| OVL-013 | Titan's Teacup | no matching artwork supplied | original `ovl-013.svg` |
| OVL-014 | Gravity Loom | `03_44_11-1.png` | `ovl-014.jpg` |
| OVL-015 | Comet Choir Crystal | `03_44_13-2.png` | `ovl-015.jpg` |
| OVL-016 | Memory Weave | `03_44_14-3.png` | `ovl-016.jpg` |
| OVL-017 | Pocket Aurora | `03_44_15-4.png` | `ovl-017.jpg` |
| OVL-018 | Tomorrow's Hourglass | `03_45_18-4.png` | `ovl-018.jpg` |
| OVL-019 | Hologarden Vessel | `03_44_15-5.png` | `ovl-019.jpg` |
| OVL-020 | Echo Fabricator | `03_44_16-6.png` | `ovl-020.jpg` |

The two supplied 5 × 2 collage files show the same first ten products. The catalog version has explicit ID/name labels; the corresponding unlabeled version supplied the crops for OVL-002–009 so no label text appears in an individual product image. Crops are approximately 303 × 508 pixels, which limits their detail-page sharpness until individual high-resolution originals are supplied. OVL-001 and OVL-010 use their separate high-resolution portraits.

Each JPEG also has an `-thumb.jpg` version for cards. The detail page uses the larger file. If a thumbnail fails, the component tries the larger JPEG, then the original per-product SVG, then the market SVG. For OVL-012 and OVL-013, the original per-product SVG remains in use everywhere. Assets are under `public/assets/products/`; source downloads are not copied into the repository.

The site labels these as fictional collectibles. Dream Coins have no real-world monetary value.
