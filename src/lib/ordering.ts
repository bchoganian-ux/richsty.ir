import "server-only";
import { db } from "@/lib/db";

type Delegate = {
  findMany(a: object): Promise<{ id: string }[]>;
  update(a: { where: { id: string }; data: { sortOrder: number } }): Promise<unknown>;
  aggregate(a: object): Promise<{ _max: { sortOrder: number | null } }>;
};
type Model = "serviceCategory" | "service" | "package" | "productCategory" | "product";

/** Swap a row with its neighbour (sortOrder normalized to 0..n-1). Returns false if it cannot move. */
export async function moveRow(model: Model, id: string, direction: "up" | "down") {
  return db.$transaction(async (tx) => {
    const d = tx[model] as unknown as Delegate;
    const ids = (await d.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } })).map((r) => r.id);
    const i = ids.indexOf(id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return false;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    for (const [order, rid] of ids.entries()) await d.update({ where: { id: rid }, data: { sortOrder: order } });
    return true;
  });
}

export async function nextSortOrder(model: Model) {
  const r = await (db[model] as unknown as Delegate).aggregate({ _max: { sortOrder: true } });
  return (r._max.sortOrder ?? -1) + 1;
}
