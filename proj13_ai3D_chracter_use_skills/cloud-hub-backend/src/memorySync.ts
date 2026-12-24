import type { Collection } from 'mongodb';
import type { CleanCognitiveMemoryInput } from './auth.js';
import type { CognitiveMemorySyncDocument } from './mongo.js';

function newest<T extends { updated_at: number }>(
  items: T[], key: (item: T) => string, limit: number,
  priority: (item: T) => number, combine?: (latest: T, older: T) => T
): T[] {
  const unique = new Map<string, T>();
  for (const item of items) {
    const id = key(item);
    const previous = unique.get(id);
    if (!previous) {
      unique.set(id, item);
      continue;
    }
    const [latest, older] = item.updated_at >= previous.updated_at
      ? [item, previous] : [previous, item];
    unique.set(id, combine ? combine(latest, older) : latest);
  }
  return [...unique.values()]
    .sort((a, b) => b.updated_at - a.updated_at || priority(b) - priority(a))
    .slice(0, limit);
}

export async function syncMemory(
  collection: Pick<Collection<CognitiveMemorySyncDocument>, 'findOne' | 'updateOne'>,
  userSub: string,
  input: CleanCognitiveMemoryInput
): Promise<CognitiveMemorySyncDocument> {
  const user = { user_sub: userSub };
  for (let attempt = 0; attempt < 6; attempt++) {
    const existing = await collection.findOne(user);
    const merged: CognitiveMemorySyncDocument = {
      ...user,
      facts: newest([...(existing?.facts ?? []), ...input.facts], f => f.key, 150, f => f.importance),
      rules: newest([...(existing?.rules ?? []), ...input.rules], r => r.rule_key, 80, r => r.hit_count),
      playbooks: newest([...(existing?.playbooks ?? []), ...input.playbooks],
        p => p.playbook_id, 80, p => p.success_count,
        (latest, older) => ({
          ...latest, success_count: Math.max(latest.success_count, older.success_count),
        })),
      // Keep the compare-and-swap token distinct even within one millisecond.
      updated_at_ms: Math.max(Date.now(), (existing?.updated_at_ms ?? 0) + 1),
    };
    if (existing) {
      const result = await collection.updateOne(
        { _id: existing._id, updated_at_ms: existing.updated_at_ms ?? { $exists: false } },
        { $set: merged }
      );
      if (result.matchedCount) return merged;
    } else {
      try {
        const result = await collection.updateOne(user, { $setOnInsert: merged }, { upsert: true });
        if (result.upsertedCount) return merged;
      } catch (error) {
        // A concurrent first sync can win the unique user_sub index.
        if ((error as { code?: number })?.code !== 11000) throw error;
      }
    }
  }
  throw new Error('Bộ nhớ đang được cập nhật liên tục. Vui lòng đồng bộ lại.');
}
