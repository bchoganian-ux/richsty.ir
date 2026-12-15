# ریچ استایل مشهد (Rich Style Mashhad)

پلتفرم جامع رزرو آنلاین و مدیریت **آرایشگاه‌های زنانه و مردانه مشهد** (Multi-Salon Marketplace).
Next.js 16 · Prisma 7 · MariaDB · Tailwind 4 · فارسی (RTL).

- **مستند جامع معماری و ادامه توسعه (AI Handoff):** [`PROJECT_HANDOFF.md`](./PROJECT_HANDOFF.md)
- **وضعیت و تاریخچه پروژه:** [`PROJECT_STATUS.md`](./PROJECT_STATUS.md)
- **مخزن گیت‌هاب:** https://github.com/bchoganian-ux/richsty.ir
- **ویرایش آنلاین (VS Code Web):** https://github.dev/bchoganian-ux/richsty.ir

## راه‌اندازی روی ویندوز (لوکال)

پیش‌نیازها: Node.js 22 یا جدیدتر، MariaDB 10.6+ (یا MySQL 8)، Git.

۱. در MariaDB دو دیتابیس و یک کاربر مخصوص بسازید (رمز را خودتان انتخاب کنید):

```sql
CREATE DATABASE richstyle CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE richstyle_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'richstyle'@'localhost' IDENTIFIED BY 'YOUR_PASSWORD';
GRANT ALL ON richstyle.* TO 'richstyle'@'localhost';
GRANT ALL ON richstyle_test.* TO 'richstyle'@'localhost';
-- needed for the shadow database used by `prisma migrate dev`:
GRANT CREATE, DROP ON *.* TO 'richstyle'@'localhost';
GRANT ALL ON `prisma\_migrate\_shadow\_db%`.* TO 'richstyle'@'localhost';
```

اگر فقط می‌خواهید migrationهای موجود را اعمال کنید (بدون shadow database)، از `npx.cmd prisma migrate deploy` استفاده کنید.

۲. فایل `.env.example` را به `.env` کپی کنید و مقدارها را پر کنید (این فایل هرگز commit نمی‌شود).

۳. در PowerShell داخل پوشه پروژه:

```powershell
npm.cmd install
npx.cmd prisma migrate dev
npm.cmd run db:seed            # ساخت مدیر کل از مقادیر SEED_ADMIN_* در .env
npm.cmd run seed:marketplace   # افزودن داده‌های نمونه مشهد (۴ سالن، ۱۰ آرایشگر، پلن‌ها، نمونه‌کار و وبلاگ)
npm.cmd run dev
```

سایت روی http://localhost:3000 بالا می‌آید. بعد از ساخت مدیر، `SEED_ADMIN_PASSWORD` را از `.env` پاک کنید.

## تست‌ها

```powershell
npm.cmd test                          # تست‌های واحد (روی دیتابیس richstyle_test)
npx.cmd playwright install chromium   # فقط بار اول
npm.cmd run build
npm.cmd run test:e2e                  # تست‌های مرورگر (روی دیتابیس تست)
```

تست‌ها فقط روی دیتابیسی اجرا می‌شوند که نامش با `_test` تمام شود و با `DATABASE_URL` یکی نباشد.

## انتقال به هاست

بعداً (مثل nicad) با خروجی `standalone` و یک اسکریپت بسته‌سازی انجام می‌شود. فعلاً فقط لوکال.
