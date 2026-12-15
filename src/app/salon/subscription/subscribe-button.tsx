"use client";

import { useActionState } from "react";
import { subscribeSalonPlanAction, type ActionResult } from "@/lib/salons/actions";
import { Button } from "@/components/ui/button";

const initial: ActionResult = {};

export function SubscribeButton({ planId, isFeatured }: { planId: string; isFeatured?: boolean }) {
  const [state, action, pending] = useActionState(subscribeSalonPlanAction, initial);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="planId" value={planId} />
      <Button type="submit" variant={isFeatured ? "primary" : "secondary"} className="w-full" disabled={pending}>
        {pending ? "در حال فعال‌سازی..." : "فعال‌سازی این پلن"}
      </Button>
      {state.error && <p className="text-xs text-danger">{state.error}</p>}
      {state.message && <p className="text-xs text-success">{state.message}</p>}
    </form>
  );
}
