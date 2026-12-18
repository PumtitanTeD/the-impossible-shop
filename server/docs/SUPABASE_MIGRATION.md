# OVL111: SQLite → Supabase PostgreSQL

## สถานะ ณ 18 ตุลาคม 2026

Backend ใช้ Supabase PostgreSQL เป็นฐานข้อมูลหลักแล้ว โดยยังใช้ Fastify, Prisma และระบบ Authentication/Session เดิม ไม่ใช้ Supabase Auth หรือ SDK. SQLite เดิมและ migration history เดิมยังอยู่ครบ ไม่มีการแก้ Frontend หรือ Deploy. Dream Coin เป็นเครดิตจำลอง ไม่มีมูลค่าเงินจริง.

- SQLite snapshot ก่อนย้าย: `server/backups/2026-10-18-supabase-cutover/dev.db` (421,888 bytes; SHA-256 `D6ED891511B69D7C1AD2B01E46DF2C9A09A2EE5A98E6CA1674667F17FA3B7036`). `integrity_check` ผ่าน, foreign key errors = 0.
- PostgreSQL migrations 3 ชุดติดตั้งสำเร็จ: initial schema, integrity constraints และการปิดสิทธิ์เข้าตารางของ `anon`/`authenticated` พร้อมเปิด RLS. ไม่ใช้ SQLite SQL migration กับ PostgreSQL.
- Import 22 ตาราง 96 แถวสำเร็จใน transaction เดียว. เทียบทุกแถวกับไฟล์ Export แล้วตรงกัน; integrity checks ทุกตัวผ่าน.
- Session 3 แถวและ one-time token 1 แถวไม่ได้ย้าย ผู้ใช้ต้อง Login ใหม่. Password hashes และ IDs ของผู้ใช้ถูกเก็บไว้.
- ทดสอบ API ที่อ่านจริงผ่าน HTTP, ทดสอบ API ที่เขียนจริงบน Supabase 49 checks, และตรวจ integrity หลังทดสอบผ่าน. ดู [รายงานผล](SUPABASE_MIGRATION_REPORT.md).

## เปิดใช้งานแบบง่าย

เปิด Terminal ที่ `server/` แล้วรัน:

```powershell
npm run db:check
npm run dev
```

เมื่อเห็น `The Impossible Shop demo API at http://127.0.0.1:4311` ให้เปิด Terminal อีกอัน:

```powershell
(Invoke-RestMethod 'http://127.0.0.1:4311/health').data
(Invoke-RestMethod 'http://127.0.0.1:4311/markets').data.Count
(Invoke-RestMethod 'http://127.0.0.1:4311/products?limit=100').meta.total
```

ผล ณ เวลาตัดข้อมูลคือ database `ok`, 4 ตลาด และ 20 สินค้าที่ยังแสดงในตลาด. ข้อมูล QA ที่สร้างหลังจากนั้นถูก archive และบัญชี QA ถูก suspend. หยุดเซิร์ฟเวอร์ด้วย `Ctrl+C`. ดูตัวอย่าง Register/Login/Wallet ใน [README](../README.md).

## ตั้งค่า `.env` ใหม่เมื่อจำเป็น

ไฟล์ `server/.env` ใช้งานได้แล้วในเครื่องนี้และถูก ignore โดย Git; ไม่ต้องตั้งค่าใหม่เพื่อทดลองเปิด Backend. หากต้องเปลี่ยนรหัสผ่านหรือโปรเจกต์ ให้ใช้ [`.env.example`](../.env.example) เป็นตัวอย่าง. ใส่ Session pooler URL ใน `DATABASE_URL` และ Direct URL ใน `DIRECT_URL` หากเครือข่ายรองรับ; มิฉะนั้นใช้ Session pooler URL เดียวกัน. ห้ามส่ง URL ที่มีรหัสผ่านในแชตหรือ commit ลง Git.

Certificate ของ Supabase อยู่ที่ `server/private/supabase-ca.crt` ซึ่งถูก ignore โดย Git. โปรแกรมตรวจ TLS และ hostname; อย่าปิดการตรวจ certificate. ไม่ต้องติดตั้ง PostgreSQL Server, psql หรือ Docker ในเครื่อง.

## คำสั่งตรวจระบบ

```powershell
npm run db:check
npm run db:audit
npm run typecheck
npm run build
npm test
```

`npm test` ใช้ SQLite test database แยกและเป็น regression suite. การทดสอบ Supabase จริงได้รันเพิ่มแล้ว. `npm run db:smoke` ตรวจ API ที่อ่านกับ Supabase. `npm run db:integration:write -- --write-qa-data` **เขียนข้อมูล QA จริง**; ใช้เฉพาะเมื่อยอมรับว่าจะมีข้อมูล QA ค้างเพื่อ audit. คำสั่งจะ archive สินค้า QA, suspend บัญชี QA และ revoke sessions เมื่อจบ. ไม่ต้องรันซ้ำเพื่อเริ่มใช้งาน.

`npm run db:verify -- backups/2026-10-18-supabase-cutover/transfer` ใช้เทียบฐานเป้าหมายกับ Snapshot แบบตรงทุกแถว **ก่อน** มีข้อมูลใหม่. หลังเปิดใช้งานหรือทดสอบที่เขียนข้อมูล ให้ใช้ `npm run db:audit` แทน; การเทียบจำนวนแถวกับ Snapshot เก่าจะไม่ตรงตามธรรมชาติ.

## Backup, Restore และการย้ายซ้ำ

SQLite เดิมอยู่ที่ `server/prisma/dev.db`; snapshot และ export อยู่ใต้ `server/backups/` ซึ่งถูก ignore โดย Git และมีข้อมูลส่วนบุคคลรวมถึง password hashes. อย่านำขึ้น Git. สำรอง SQLite ใหม่แบบ consistent snapshot ด้วย `node scripts/backup-sqlite.mjs prisma/dev.db backups/<ชื่อใหม่>/dev.db`; ตรวจด้วย `node scripts/audit-database.mjs backups/<ชื่อใหม่>/dev.db`; ทดสอบ restore ลง **ไฟล์ใหม่** ด้วย `node scripts/restore-sqlite-copy.mjs <snapshot> <ไฟล์ปลายทางใหม่>`. ห้ามเขียนทับ SQLite เดิมขณะ Backend เปิดอยู่.

การกู้ PostgreSQL จาก cutover export ต้องใช้ **โปรเจกต์ Supabase ใหม่ที่ว่าง**: ตั้ง `.env` ให้ชี้โปรเจกต์ใหม่นั้น, รัน `npm run db:migrate`, `npm run db:import -- backups/2026-10-18-supabase-cutover/transfer`, แล้ว `npm run db:verify -- backups/2026-10-18-supabase-cutover/transfer`. Import ปฏิเสธตารางแอปที่ไม่ว่างและ rollback หากล้มเหลว. อย่ารัน import อีกครั้งบนฐานหลักที่มีข้อมูลแล้ว. ข้อมูลที่เกิดหลัง cutover ต้องกู้จาก Backup ของ Supabase ตามแพ็กเกจที่ใช้.

ไม่มีการใช้ `prisma db push --force-reset` หรือคำสั่งลบข้อมูล. หากต้องการดูรายละเอียดลำดับ Export/Transform/Import และ mapping ให้ดู [แผน migration](POSTGRESQL_MIGRATION_PLAN.md) และ [data mapping](DATA_MIGRATION_MAPPING.md). Backend นี้ยังไม่ได้รับรองสำหรับ Production.
