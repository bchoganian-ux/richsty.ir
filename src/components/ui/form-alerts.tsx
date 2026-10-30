import type { FormState } from "@/lib/form";
import { Alert } from "./alert";

export function FormAlerts({ state }: { state: FormState }) {
  return (
    <>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.success && <Alert tone="success">{state.success}</Alert>}
    </>
  );
}
