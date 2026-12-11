// RA: replacement for mikowals:batch-insert, which is Fibers-only and has no Meteor 3 version.
// Docs are inserted one at a time, in order, keeping any _id they already have.
//
// batchInsert skipped collection2, so these do too (`bypassCollection2`): the docs are copies of
// docs that are already in the database, or archives checked against the schema before they get
// here. Turning validation on is a separate change, because it would also clean (strip) fields.

type InsertableCollection = Mongo.Collection<any>;

const BYPASS = { bypassCollection2: true };

/**
 * Insert many docs on the server. Use this in server code and async method bodies.
 */
export async function insertManyAsync(collection: InsertableCollection, docs: any[]): Promise<string[]> {
  const ids: string[] = [];
  for (const doc of docs) {
    // @ts-expect-error collection2 adds the options argument
    ids.push(await collection.insertAsync(doc, BYPASS));
  }
  return ids;
}

/**
 * Insert many docs synchronously. Only for a method's browser simulation, which on Meteor 2.16
 * ends at its first await.
 */
export function insertManySync(collection: InsertableCollection, docs: any[]): string[] {
  // @ts-expect-error collection2 adds the options argument
  return docs.map(doc => collection.insert(doc, BYPASS));
}
