# The Impossible Shop — design context

The interface is a quiet museum for imaginary artifacts. Its primary action is exploring a world, then inspecting and acquiring a unique piece. The homepage establishes wonder; catalog and admin pages prioritize legibility.

## Approved Home direction

The Home route follows the owner's Grand Portal — Four Worlds reference. `src/home.css` owns this route's cinematic portal composition, gold display accents, responsive 2×2 portal layout, keyboard focus and reduced-motion behavior. Desktop uses the original five-opening hall at `public/assets/home/impossible-hall.png`; smaller screens use the four-scene sheet at `public/assets/home/four-worlds.png`. Titles, buttons, cards, search, wallet and activity are live interface elements.

## Market page direction

The four Market routes use the Historical refined reference as a common structure: market breadcrumb, cinematic hero and guide, cross-market strip, theme/filter/sort controls, featured story, API product cards, recommendations, collection banner, and links to the other worlds. `src/pages/MarketPage.tsx` owns the shared template; `src/data/marketPresentation.ts` owns editorial copy and keyword-based theme chips; `src/market.css` owns the visual variants and responsive layout. Market names, creators, products, likes, listing prices, rarity and search results remain sourced from the Backend. The four local hero artworks live under `public/assets/markets/`. Theme chips match product names and descriptions; they are editorial groupings, not a database category field. The shared HomeHeader is also used on Market routes, while the Home route retains its existing rendering and navigation behavior.

## Product detail direction

Product routes follow the approved Option 4 Immersive Story reference. `src/pages/ProductPage.tsx` uses a shared two-column artifact hero, followed by concept, provenance, ownership timeline, trading, reviews and related creations. `src/product.css` owns the four market accents and responsive styling; the existing SVG product image and market artwork provide the visual. API data remains authoritative for names, descriptions, owners, listings, prices, wallet balances, reviews and history. A single image appears without invented gallery thumbnails. The shared HomeHeader appears on Product routes for navigation, search, wallet and profile. Buy and listing actions continue through the existing store and confirmation modal.

## Phase 4 account direction

The account routes use the four approved reference images in `docs/design/phase4/` as layout and mood references. `src/auth.css` owns the two-column portal and form treatment; `src/account.css` owns the account sidebar, profile, collection and wishlist. These routes reuse the local hall and product artwork, the global header, Georgia headings, sans-serif controls, gold borders, and dark surfaces. The account layout becomes one column with a collapsible navigation menu on smaller screens. Reference mockup names, follower numbers, ranks, prices, crypto and payment controls are illustrative only; the interface renders actual Backend account, wallet, ownership, listing and wishlist data. No global runtime token changes were made for this phase.

## Visual tokens

Runtime token owner: `src/styles.css` `:root` and `.tone-*` classes. This file documents intent; CSS owns exact runtime values.

- Background `#080e1d`, surfaces `#111a2c` and `#172237`.
- Text `#f3ead8`, muted `#aeb6c4`, borders `#34415a`.
- Shared gold `#d9ad72`; fantasy violet `#bca1ed`; historical amber `#e2b976`; space cyan `#7dc7da`; future rose `#e2a8b1`.
- Georgia for editorial headings and artifact names; Arial/Helvetica for UI and body; no remote fonts.
- Content max width 1320px. Product cards carry the artwork. Other screens use open bands, hairline separators, and few framed regions.

## Behavior and access

- Four markets share one catalog layout and have distinct color/ambient backgrounds.
- All buttons have visible keyboard focus. Native form controls keep their standard keyboard behavior.
- Animation only adds atmosphere and is disabled with `prefers-reduced-motion`.
- The floating Developer panel is intentionally visible as a demo control, not an account system.
- Product imagery is project-local SVG under `public/assets/placeholders`. The hero armillary is a local transparent PNG concept asset generated for this project; no runtime image service is used.
