import { db } from "@/lib/db";
import { wipeTables } from "./tables";

export async function resetDb() {
  await wipeTables(db);
}
