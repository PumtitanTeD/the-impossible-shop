# The Impossible Shop — Local Backend (Supabase PostgreSQL)

Node.js 24+, Fastify 5, Prisma 7.10.1, PostgreSQL, Zod และ Vitest. Backend เปิดที่ `127.0.0.1:4311` สำหรับเครื่อง Local และใช้ Supabase เฉพาะฐานข้อมูล PostgreSQL. ระบบบัญชีและ Session Cookie ยังเป็นของ Backend เอง. SQLite เดิมเก็บไว้สำหรับกู้ข้อมูลและทดสอบแยก. Frontend เชื่อมผ่าน Vite proxy ที่ `http://localhost:5173/backend`; ดู [Integration report](../INTEGRATION_REPORT.md).

> This is a fictional marketplace. All items and Dream Coins are virtual and have no real-world monetary value.

## เริ่มใช้งาน

ต้องมีฐานข้อมูล PostgreSQL (เช่น Supabase) ก่อน: คัดลอก `server/.env.example` เป็น `server/.env` แล้วใส่ค่าของคุณเอง จากนั้นเปิด PowerShell ใน `server/` แล้วรัน:

```powershell
npm run db:check
npm run dev
```

**อย่ารัน `db:import` หรือ `db:seed` กับฐานหลักที่มีข้อมูลแล้ว.** คู่มือ [Supabase](docs/SUPABASE_MIGRATION.md) อธิบายการตั้งค่าใหม่, Backup/Restore และการตรวจระบบ. ดู [รายงานผลการย้ายจริง](docs/SUPABASE_MIGRATION_REPORT.md).

ถ้าจะสร้าง Admin คนแรก ให้เปิด Terminal ใน `server/` แล้วรัน `npm run admin:bootstrap`. **Username ห้ามเว้นว่าง:** ใช้ 3–30 ตัวอักษร เริ่มด้วย a–z แล้วตามด้วย a–z, 0–9 หรือ `_` เช่น `pumadmin`. คำสั่งจะตรวจแต่ละช่องและให้กรอกใหม่ทันทีหากไม่ถูกต้อง; รหัสผ่านจะไม่แสดงบนหน้าจอ. ต้องเห็น `Local admin created: ...` ก่อนเริ่ม `npm run dev`. ไม่มีรหัสผ่านเริ่มต้นในโค้ด. Demo User ชื่อ `admin` เดิมยังอยู่เพื่อเก็บประวัติ แต่ Login ไม่ได้.

## ทดลอง API แบบง่าย

เมื่อ Backend เปิดอยู่ เปิด PowerShell อีกหน้าต่าง แล้วรันคำสั่งชุดนี้ใน **Terminal เดียวกันตั้งแต่บรรทัดแรก**. ตัวแปร `$api` และ `$shopSession` จะไม่ติดตามไปยัง Terminal ใหม่:

```powershell
$api = 'http://127.0.0.1:4311/api/v1'
$body = @{username='explorer01';email='explorer01@example.test';password='LongDemoPassword123!'} | ConvertTo-Json
Invoke-RestMethod "$api/auth/register" -Method Post -ContentType 'application/json' -Body $body -SessionVariable shopSession
Invoke-RestMethod "$api/auth/me" -WebSession $shopSession
Invoke-RestMethod "$api/users/me/wallet" -WebSession $shopSession
$csrf = (Invoke-RestMethod "$api/auth/csrf" -WebSession $shopSession).data.csrfToken
Invoke-RestMethod "$api/auth/logout" -Method Post -WebSession $shopSession -ContentType 'application/json' -Body '{}' -Headers @{'x-csrf-token'=$csrf}
```

ผลที่คาด: Register สำเร็จ, `/auth/me` แสดง `explorer01`, Wallet เริ่มต้น 10,000 DC แล้ว Logout สำเร็จ. หากเคยลงทะเบียนชื่อนี้แล้ว ให้เปลี่ยน username และ email. หากเปิด Terminal ใหม่และมีบัญชีอยู่แล้ว ให้ Login ก่อนขอ CSRF token:

```powershell
$api = 'http://127.0.0.1:4311/api/v1'
$login = @{identifier='explorer01';password='LongDemoPassword123!'} | ConvertTo-Json
Invoke-RestMethod "$api/auth/login" -Method Post -ContentType 'application/json' -Body $login -SessionVariable shopSession
$csrf = (Invoke-RestMethod "$api/auth/csrf" -WebSession $shopSession).data.csrfToken
Invoke-RestMethod "$api/auth/logout" -Method Post -WebSession $shopSession -ContentType 'application/json' -Body '{}' -Headers @{'x-csrf-token'=$csrf}
```

Health/ตลาด/สินค้าอ่านได้โดยไม่ Login:

```powershell
Invoke-RestMethod http://127.0.0.1:4311/health
(Invoke-RestMethod http://127.0.0.1:4311/markets).data.Count
(Invoke-RestMethod 'http://127.0.0.1:4311/products?limit=100').meta.total
```

ควรได้ `ok`, `4`, `20` ตามลำดับ. ค่า `ok` อยู่ใน `(Invoke-RestMethod 'http://127.0.0.1:4311/health').data.status`. หยุด Backend ด้วย `Ctrl+C`. เอกสาร OpenAPI อยู่ที่ `http://127.0.0.1:4311/openapi.json`.

## ทดสอบอัตโนมัติ

```powershell
npm run typecheck
npm run build
npm test
```

Tests เดิมสร้าง SQLite ชั่วคราวใน Temp และไม่แตะ `prisma/dev.db` หรือ Supabase. ครอบคลุม Session, Cookie, CSRF, Password Reset, สิทธิ์, Wallet, ซื้อขายพร้อมกัน, Rollback และ regression เดิม. มีชุด Integration บน Supabase จริงที่รันผ่านแล้ว; รายละเอียดอยู่ใน [รายงานผล](docs/SUPABASE_MIGRATION_REPORT.md). หลังมีข้อมูลใหม่ ให้ใช้ `npm run db:audit` ตรวจ integrity ฐานปัจจุบัน.

## Admin จัดการ Dream Coin

Admin ที่ Login แล้วสามารถดู Wallet และ Ledger, แจก/ชดเชย/ปรับเพิ่ม/ปรับลด DC และค้นหาประวัติได้ที่ `/api/v1/admin/`. การปรับยอดต้องมีเหตุผล, CSRF token และ `Idempotency-Key`; คำขอซ้ำจะไม่เปลี่ยนยอดอีกครั้ง. ดูวิธีทดลองด้วย PowerShell ใน [API_ADMIN_WALLET.md](docs/API_ADMIN_WALLET.md) และกติกาข้อมูลใน [ADMIN_DC_MANAGEMENT.md](docs/ADMIN_DC_MANAGEMENT.md). DC เป็นเครดิตจำลองเท่านั้น ไม่มีช่องทางซื้อหรือถอนเป็นเงินจริง.

## ข้อมูลและขอบเขต

- ค่าเริ่มต้น: `INITIAL_WALLET_DC=10000`, `SESSION_HOURS=168`, `PORT=4311`. ดู [.env.example](.env.example). Backend โหลด `server/.env` อัตโนมัติเมื่อเปิดจากโฟลเดอร์ `server/`. ไฟล์จริงถูก ignore โดย Git.
- Username และ Email เก็บเป็นตัวพิมพ์เล็ก. รหัสผ่านต้องมี 12–128 ตัวอักษร มีตัวอักษรและตัวเลข.
- Email Verification และ Password Reset แสดงลิงก์ที่ Backend Terminal เท่านั้น. API ไม่ส่ง Token กลับ. วิธีนี้ใช้เฉพาะ Local Development.
- Session Cookie เป็น HttpOnly, SameSite=Strict และใช้ Secure เมื่อเป็น HTTPS. ไม่มี CORS. ระบบไม่เปิดใช้งานใน `NODE_ENV=production` เพราะยังไม่มี HTTPS และ Email Delivery จริง.
- `x-demo-user-id` ถูกเลิกใช้สำหรับการยืนยันตัวตน. Demo identities เดิมไม่มี Credentials และไม่มีการโอนสินค้าจาก Demo ไปบัญชีใหม่อัตโนมัติ.

เอกสารเพิ่มเติม: [Auth architecture](docs/AUTH_ARCHITECTURE.md), [User system](docs/USER_SYSTEM.md), [RBAC matrix](docs/RBAC_MATRIX.md), [Auth API](docs/API_AUTH_REFERENCE.md), [Migration](docs/DATABASE_MIGRATION.md), [Security checklist](docs/SECURITY_CHECKLIST.md), [Frontend integration TODO](docs/FRONTEND_INTEGRATION_TODO.md), [Database schema](docs/SCHEMA.md), [Business rules](docs/BUSINESS_RULES.md).
