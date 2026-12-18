# Database Schema

v2 adds credentialless historic Demo identities and registered accounts. User has `kind`, `status`, `deletedAt`; new tables are UserCredential, UserProfile, UserPreference, Session, PasswordResetToken, EmailVerificationToken and SecurityAuditLog. Credentials and token hashes are private. See [DATABASE_MIGRATION.md](DATABASE_MIGRATION.md) for backup, mapping and migration details.

SQLite อยู่ที่ `prisma/dev.db` โดยค่าเริ่มต้น; `DATABASE_URL=file:C:/absolute/path/to/database.db` เปลี่ยนตำแหน่งได้. Prisma Schema: [`prisma/schema.prisma`](../prisma/schema.prisma). Migration 4 ชุดใน [`prisma/migrations`](../prisma/migrations): initial, product archive, auth users v2, admin DC management. Migration initial เพิ่ม SQLite `CHECK` ให้ balance/balanceAfter ≥ 0, price > 0, rating 1–5; Migration v2 เพิ่ม `CHECK` สำหรับ role/kind/status; Migration admin DC เพิ่มเงื่อนไข adjustment และ immutable ledger triggers.

| Model | ความสัมพันธ์/กฎสำคัญ |
|---|---|
| `User` | Role USER/MODERATOR/ADMIN, kind DEMO/REGISTERED, status ACTIVE/SUSPENDED/BANNED/DELETED; หนึ่ง Wallet ต่อ User |
| `UserCredential` | Username/Email unique, Argon2id password hash, optional verification time; มีเฉพาะบัญชี REGISTERED |
| `UserProfile`, `UserPreference` | ข้อมูล Public/Profile Visibility และ Preferences แยกจาก Credential |
| `Session` | Token hash unique, CSRF hash, expiry, revocation |
| `PasswordResetToken`, `EmailVerificationToken` | Token hash unique, expiry, one-time use |
| `SecurityAuditLog` | เหตุการณ์บัญชีโดยไม่เก็บ Secret |
| `Market` | Product หลายชิ้น; ID/Name ไม่ซ้ำ |
| `Product` | หนึ่ง `ownerId` ปัจจุบัน, creator, market; `ACTIVE` หรือ `ARCHIVED` |
| `OwnershipEvent` | เหตุการณ์ owner เริ่มต้นและการโอน; `purchaseId` unique |
| `Listing` | หนึ่ง record ต่อ Product (`productId` unique); `ACTIVE`, `SOLD`, `CANCELLED` |
| `Wallet` | `userId` เป็น PK, balance จำนวนเต็มไม่ติดลบ |
| `WalletTransaction` | Ledger เพิ่ม/ลด DC พร้อมยอดหลังรายการและ purchase อ้างอิง |
| `Purchase` | buyer, seller, product, ราคา ณ วันที่ซื้อ |
| `Submission` | ผู้เสนอ, reviewer, status `PENDING`/`APPROVED`/`REJECTED`, productId unique |
| `Wishlist`, `Like` | Composite PK `(userId, productId)` ป้องกันซ้ำ |
| `Review` | Unique `(userId, productId)`, rating 1–5 |
| `Follow` | Composite PK `(followerId, creatorId)` |
| `Report` | OPEN/RESOLVED พร้อม resolver |
| `AdminAuditLog` | บันทึกการเปลี่ยนข้อมูล Admin |

Indexes สำคัญ: Product `(marketId, createdAt)`, `ownerId`, `creatorId`, `name`; Listing `(status, price)` และ `(sellerId, status)`; WalletTransaction `(walletUserId, createdAt)`; Purchase ตาม product/buyer/seller + date; Submission/Report ตาม status + date; Review/Like ตาม product; Audit ตาม admin/action + date.

การ Archive สินค้าไม่ลบ Ownership/Purchase/Ledger. การลบ Market จะถูกปฏิเสธถ้ายังมี Product อ้างอิง รวมสินค้าที่ Archive แล้ว เพื่อรักษาประวัติ.

ก่อนแก้ Migration ของฐานข้อมูลที่มีข้อมูล ให้หยุด Server และสำรองไฟล์ `.db` รวม `.db-wal`/`.db-shm` (ถ้ามี) เป็นชุดเดียวกัน. การเปลี่ยนเป็น PostgreSQL ต้องสร้าง Migration ใหม่จาก Prisma Schema และเปลี่ยน adapter/datasource; Service ใช้ Prisma API และ transaction โดยไม่ใช้ SQLite SQL สำหรับกฎซื้อขาย.

การเตรียม PostgreSQL แบบแยกจาก SQLite อยู่ที่ [POSTGRESQL_MIGRATION_PLAN.md](POSTGRESQL_MIGRATION_PLAN.md). ยังไม่ได้เปลี่ยน provider ของแอปหลัก.
