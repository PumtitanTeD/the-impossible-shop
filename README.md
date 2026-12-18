# The Impossible Shop

A fictional marketplace for impossible artifacts: browse markets, open a product, collect it with **Dream Coins**, list it for sale, and read the lore behind each piece. Everything in it is make-believe. Dream Coins have no real-world monetary value and cannot be bought or withdrawn.

> **ภาษาไทยโดยย่อ:** ซอร์สโค้ดของร้านจำลอง "The Impossible Shop" (React + Vite + Fastify + Prisma + PostgreSQL) ปล่อยเฉพาะโค้ด ไม่มีข้อมูลฐานข้อมูล ไม่มีไฟล์ตั้งค่าโฮสติ้ง และไม่มีภาพอาร์ตที่สร้างด้วย AI ดูหัวข้อ "What is not included" ด้านล่าง

This repository is a **source-only release**. It is a working prototype, not a production service.

> **Status:** the original deployment's database is **temporarily disabled**, so there is no live demo right now. To try the project, run it locally against your own PostgreSQL database (see Quick start).
> **สถานะ:** ฐานข้อมูลของเว็บต้นฉบับ**ปิดใช้งานชั่วคราว** ตอนนี้จึงไม่มีเว็บให้ลองใช้ ถ้าจะลองให้รันในเครื่องกับฐานข้อมูล PostgreSQL ของคุณเอง

## What is in it

- **Frontend** (`src/`): React 19, Vite 7, TypeScript, Zustand, React Router. Markets, product pages with lore, search, wishlist, community gallery and submissions, creator hub, wallet, and an admin area.
- **Backend** (`server/`): Fastify 5 with Prisma 7 on PostgreSQL. Own account system with HttpOnly session cookies and CSRF tokens, role-based permissions, a Dream Coin wallet and ledger with idempotent admin adjustments, and an OpenAPI document (`server/openapi.json`).
- **Static mode**: `npm run build:static` builds a frontend-only showcase that talks to Supabase Auth with a public key. Set your own project reference in `src/config/supabaseAuth.ts` (see below).
- **Docs**: design notes in `DESIGN.md` and `UX-CONTRACT.md`; API, schema, business rules and security notes in `server/docs/`; extra SQL in `docs/`.

## What is not included

- **Artwork.** All artwork in the original project (product images, market art, hero and home imagery) was **generated with AI** by the author. None of it is in this repository. The 24 SVG placeholders in `public/assets/placeholders/` are included, and the UI falls back to them when an image is missing.
- **Data.** No database contents, backups, exports or user accounts. `server/data/` holds only the fictional starter catalog (4 markets, 20 products).
- **Hosting and deployment configuration.** No platform config files and no environment files. You provide your own.
- **Secrets.** No keys, passwords or connection strings. See `.env.example` and `server/.env.example`.

### Adding your own artwork

`src/data/productArtwork.ts` maps product IDs to image files. To supply your own images, put them at:

- `public/assets/products/ovl-001.jpg` and `public/assets/products/ovl-001-thumb.jpg` (and so on for each mapped product ID)
- `public/assets/home/`, `public/assets/markets/` and `public/assets/hero-armillary.png` for the home page and market backgrounds

These folders are listed in `.gitignore` so they stay out of the repository. Missing images fall back to the SVG placeholders.

## Quick start

Requirements: Node.js 24+ for `server/` (the frontend runs on a recent Node), and a PostgreSQL database for the backend.

1. Install dependencies in both places:

   ```bash
   npm install
   cd server && npm install
   ```

2. Configure the backend. Copy `server/.env.example` to `server/.env` and fill in your own database URL and settings. Never commit that file.

3. Generate the Prisma client, check the connection, and create the first admin:

   ```bash
   cd server
   npm run db:generate
   npm run db:check
   npm run admin:bootstrap
   ```

   `db:seed` and `db:import` write to the database. Read `server/README.md` and `server/docs/SUPABASE_MIGRATION.md` before running them, and only run them against a database you own and can reset.

4. Start the backend (`cd server && npm run dev`, port 4311), then the frontend in another terminal (`npm run dev`). Open <http://localhost:5173/>. The frontend proxies `/backend` to the backend, and the backend expects the `localhost:5173` origin.

### Static showcase mode

The static build uses Supabase Auth with a **public** (publishable) key. Replace `productionProjectRef` in `src/config/supabaseAuth.ts` with your own project reference, then set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env.example`). Never put a secret or service-role key in any `VITE_*` variable.

## Checks

```bash
npm run typecheck
npm test
npm run build
cd server
npm run typecheck
npm test
```

Backend tests need the generated Prisma client (`npm run db:generate`). Scripts under `server/scripts/` and `server/postgresql/scripts/` that touch a live database are guarded by `server/scripts/database-write-guard.mjs`; read it before pointing any of them at real data.

## Notes for contributors and forkers

- Some scripts (`scripts/test-*.mjs`, `server/scripts/test-supabase-writes.mjs`) are QA tools for the author's own two-project Supabase setup. They contain placeholder project references and will refuse to run until you set your own. They are provided as examples.
- Some docs under `server/docs/` and `INTEGRATION_REPORT.md` are working reports from the author's original environment. They are kept for context and may mention steps specific to that setup.

## License

MIT. See [LICENSE](LICENSE). The AI-generated artwork described above is not part of this release and is not covered by this license.
