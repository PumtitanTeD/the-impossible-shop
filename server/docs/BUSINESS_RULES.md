# Business Rules

Since v2, marketplace mutations derive the actor from an authenticated server-side session and require a CSRF token. Historic Demo users retain ownership and balances but have no credentials. New registered users receive their own wallet and UUID. There is no automatic transfer of Demo inventory. Suspended/banned/deleted accounts cannot create new transactions; the purchase transaction checks buyer and seller status.

## Dream Coin

DC เป็นเครดิตใน Demo เท่านั้น ไม่มีเงินจริง, เติม, ถอน หรือแลกเปลี่ยน. Seed ให้ Demo User เดิมคนละ 10,000 DC และลง Ledger `SEED_GRANT` ครั้งเดียว. Register สร้าง Wallet และลง Ledger `INITIAL_GRANT` ครั้งเดียวตาม Config (ค่าเริ่มต้น 10,000 DC). ราคาขายเป็นจำนวนเต็ม 1–1,000,000. Client ส่งได้เฉพาะราคาตอนเจ้าของสร้าง Listing; ซื้อแล้วราคาถูกอ่านจากฐานข้อมูล.

Admin สามารถแจก, ชดเชย หรือปรับยอด DC จำลองของบัญชี REGISTERED ที่ ACTIVE ผ่าน `/api/v1/admin/users/:userId/wallet/adjustments` โดยต้องระบุเหตุผลและ `Idempotency-Key`. Backend กำหนดทิศทางเครดิต/เดบิตจากชนิดรายการ อ่านยอดจากฐานข้อมูล และบันทึก Wallet, Ledger, AdminAuditLog ใน Transaction เดียว. Ledger เป็นแบบเพิ่มรายการใหม่เท่านั้น; การแก้ไขย้อนหลังใช้ adjustment ใหม่พร้อม `referenceId`. ดู [ADMIN_DC_MANAGEMENT.md](ADMIN_DC_MANAGEMENT.md).

## ซื้อขาย 1/1

1. ตรวจ Listing `ACTIVE`, Product `ACTIVE`, seller = owner และ buyer ≠ seller.
2. ใน Prisma transaction เดียว: เปลี่ยน Listing เป็น `SOLD` แบบมีเงื่อนไข, หัก Wallet เฉพาะเมื่อ balance ≥ ราคา, เพิ่ม Wallet ผู้ขาย, เปลี่ยน owner แบบมีเงื่อนไข, สร้าง Purchase, Ledger 2 ฝั่ง และ OwnershipEvent.
3. ถ้าขั้นใดล้มเหลว transaction rollback ทั้งหมด. Database CHECK เป็นชั้นป้องกันยอดติดลบอีกชั้น.
4. SQLite serialize writer; การแข่งซื้อสินค้าหนึ่งชิ้นมีผู้สำเร็จได้คนเดียว. อีกคำขอได้ Conflict แล้วต้องโหลดสถานะใหม่. Integration test ใช้ `Promise.all` ตรวจ 1 Purchase และยอด DC รวมคงเดิม.
5. Owner ใหม่เลือกเก็บ (Listing `SOLD`) หรือสร้าง Listing ใหม่. Owner เดิมลงขายต่อไม่ได้.

## Submission

ผู้ใช้สร้าง `PENDING`; Admin ที่เลือกผ่าน Demo header ตัดสินด้วยการเปลี่ยนสถานะแบบมีเงื่อนไขใน transaction. `APPROVED` สร้าง Product ID ใหม่, creator/owner = submitter, OwnershipEvent เริ่มต้น, ไม่สร้าง Listing. อนุมัติซ้ำถูกปฏิเสธ. `REJECTED` ไม่สร้างสินค้า. Admin action ลง Audit Log.

## Social และ Admin

Wishlist/Like/Follow ใช้ composite key ป้องกันรายการซ้ำ. Review มีได้ 1 รายการต่อคนต่อสินค้าและ update ได้. Report ปิดโดย Admin พร้อม Audit. Product Delete เป็น Archive เพื่อเก็บประวัติ. ไม่มี Endpoint ที่เปลี่ยน owner หรือ Wallet balance โดยตรง.

## Security boundary

API bind `127.0.0.1`, ไม่รับ client จาก IP ภายนอก, ไม่เปิด CORS, ตรวจ input ด้วย Zod, ใช้ Prisma parameterized queries, จำกัด body 16 KiB, rate limit 120/minute และไม่ส่ง Stack Trace. Role ถูกอ่านจากฐานข้อมูลผ่าน Session และตรวจใน Backend. `x-demo-user-id` ไม่ใช้ยืนยันตัวตนอีกต่อไป.
