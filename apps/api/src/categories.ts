import { and, eq, sql } from "drizzle-orm";
import type { Executor } from "./db/client";
import { category } from "./db/schema";

/** Matches names regardless of case, so "car" and "Car" stay one category. */
export async function findOrCreateCategory(
  db: Executor,
  userId: string,
  name: string,
): Promise<string> {
  const find = () =>
    db
      .select({ id: category.id })
      .from(category)
      .where(and(eq(category.userId, userId), sql`lower(${category.name}) = lower(${name})`))
      .limit(1);
  const [existing] = await find();
  if (existing) return existing.id;
  await db.insert(category).values({ userId, name }).onConflictDoNothing();
  const [created] = await find();
  if (!created) throw new Error("Category could not be created");
  return created.id;
}
