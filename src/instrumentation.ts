// Central server-side error logging (Next.js onRequestError hook).
export async function onRequestError(err: unknown, request: { path: string; method: string }) {
  const { logger } = await import("@/lib/logger");
  logger.error("request error", { path: request.path, method: request.method, error: err });
}
