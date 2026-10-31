import type { Metadata } from "next";
import { requireRolePage } from "@/lib/auth/guard";
import { systemStatus } from "@/lib/system/status";
import { formatJalaliDateTime, toPersianDigits } from "@/lib/format";
import { Forbidden } from "@/components/forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "وضعیت سیستم", robots: { index: false } };
export const dynamic = "force-dynamic";

const mb = (b: number) => `${toPersianDigits((b / 1024 / 1024).toFixed(1))} مگابایت`;
const gb = (b: number) => `${toPersianDigits((b / 1024 ** 3).toFixed(1))} گیگابایت`;

function Row({ label, value, testId, tone }: { label: string; value: string; testId?: string; tone?: "ok" | "bad" | "warn" }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 py-2 text-sm last:border-0" data-testid={testId}>
      <span className="text-muted">{label}</span>
      <span className={tone === "ok" ? "font-medium text-success" : tone === "bad" ? "font-medium text-danger" : tone === "warn" ? "font-medium text-accent-text" : "font-medium"} dir="auto">
        {value}
      </span>
    </div>
  );
}

export default async function SystemPage() {
  const { forbidden } = await requireRolePage(["SUPER_ADMIN"], "/admin/system");
  if (forbidden) return <Forbidden />;
  const s = await systemStatus();
  const staleBackup = s.backupAgeHours === null || s.backupAgeHours > 36;
  const lowDisk = s.disk ? s.disk.free < 1024 ** 3 || s.disk.free / s.disk.total < 0.1 : false;
  return (
    <>
      <AdminPageHeader title="وضعیت سیستم" description="برای پایش بیرونی (uptime) آدرس ‎/api/health‎ را بدهید: پاسخ ۲۰۰ یعنی سایت و پایگاه داده سالم‌اند." />
      <div className="space-y-4">
        {staleBackup && <Alert>{s.backup ? "آخرین پشتیبان بیش از ۳۶ ساعت پیش گرفته شده است." : "هنوز پشتیبانی پیدا نشد."} راهنما: docs/BACKUP.md (دستور npm run backup و زمان‌بندی روزانه).</Alert>}
        {lowDisk && <Alert>فضای خالی دیسک کم است.</Alert>}
        <Card data-testid="system-status">
          <Row label="پایگاه داده" value={s.health.ok ? `سالم (${toPersianDigits(String(s.health.ms))} میلی‌ثانیه)` : "در دسترس نیست"} tone={s.health.ok ? "ok" : "bad"} testId="sys-db" />
          <Row label="حجم پایگاه داده" value={s.dbSize === null ? "—" : mb(s.dbSize)} />
          <Row label="آخرین مایگریشن" value={s.migration ?? "—"} />
          <Row
            label="آخرین پشتیبان"
            value={s.backup ? `${formatJalaliDateTime(s.backup.time)} (${mb(s.backup.bytes)})` : "ندارد"}
            tone={staleBackup ? "warn" : "ok"}
            testId="sys-backup"
          />
          <Row label="فایل‌های خصوصی (عکس رزرو، پیوست، نمونه‌کار)" value={`${toPersianDigits(String(s.uploads.private.files))} فایل، ${mb(s.uploads.private.bytes)}`} testId="sys-uploads" />
          <Row label="فایل‌های عمومی" value={`${toPersianDigits(String(s.uploads.public.files))} فایل، ${mb(s.uploads.public.bytes)}`} />
          <Row label="فضای خالی دیسک" value={s.disk ? `${gb(s.disk.free)} از ${gb(s.disk.total)}` : "—"} tone={lowDisk ? "warn" : undefined} />
          <Row label="نسخه برنامه" value={`${s.app.version} · Node ${s.app.node} · ${s.app.env}`} testId="sys-version" />
          <Row label="مدت روشن بودن" value={`${toPersianDigits(String(Math.floor(s.app.uptimeSec / 3600)))} ساعت`} />
        </Card>
      </div>
    </>
  );
}
