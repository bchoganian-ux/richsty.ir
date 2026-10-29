import "dotenv/config";

/** Returns TEST_DATABASE_URL, refusing anything that is not clearly a separate test database. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set");
  const name = new URL(url).pathname.replace("/", "");
  if (!name.endsWith("_test") || url === process.env.DATABASE_URL)
    throw new Error("TEST_DATABASE_URL must point to a separate database whose name ends with _test");
  return url;
}
