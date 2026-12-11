// RA: export a library to a JSON file, and import one as a new library.
// Library content (the RA Core base, the Armoury, races and classes) can then be
// generated or edited outside the app and loaded in one step.
import { Meteor } from 'meteor/meteor';
import { Random } from 'meteor/random';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import SimpleSchema from 'simpl-schema';
import SCHEMA_VERSION from '/imports/constants/SCHEMA_VERSION';
import STORAGE_LIMITS from '/imports/constants/STORAGE_LIMITS';
import Libraries, { removeLibaryWorkAsync } from '/imports/api/library/Libraries';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import propertySchemasIndex from '/imports/api/properties/propertySchemasIndex';
import { assertCopyPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import { rebuildNestedSetsAsync } from '/imports/api/parenting/parentingFunctions';
import { getUserTierAsync } from '/imports/api/users/patreon/tiers';

export const LIBRARY_ARCHIVE_TYPE = 'TAC Library Archive';
export const LIBRARY_ARCHIVE_MAX_NODES = 10000;

// Fields that describe where a node sits in the database. They are rebuilt on
// import, so they're left out of the file.
const PLACEMENT_FIELDS = ['root', 'left', 'right', 'removed', 'removedAt', 'removedWith'];

export interface LibraryArchive {
  meta: {
    type: string,
    schemaVersion: number,
    archiveDate?: Date | string,
  },
  library: {
    name: string,
    description?: string,
  },
  nodes: Record<string, any>[],
}

/**
 * Build the archive for a library: its name, description and every node that
 * isn't soft-removed, in tree order. Nodes keep their _id and parentId so the
 * tree can be rebuilt; a parentId left unset means the node sits at the top.
 */
// RA: async since the Meteor 3 prep
export async function getLibraryArchive(libraryId: string): Promise<LibraryArchive> {
  const library = await Libraries.findOneAsync(libraryId);
  if (!library) throw new Meteor.Error('library-not-found', 'Library not found');
  const nodeDocs = await LibraryNodes.find({
    'root.id': libraryId,
    removed: { $ne: true },
  }, {
    sort: { left: 1 },
  }).fetchAsync();
  const nodes = nodeDocs.map(node => {
    const copy: Record<string, any> = { ...node };
    PLACEMENT_FIELDS.forEach(field => delete copy[field]);
    return copy;
  });
  return {
    meta: {
      type: LIBRARY_ARCHIVE_TYPE,
      schemaVersion: SCHEMA_VERSION,
      archiveDate: new Date(),
    },
    library: {
      name: library.name,
      description: library.description,
    },
    nodes,
  };
}

/**
 * Check an archive before anything is written. Throws a Meteor.Error that
 * names the first problem found.
 */
export function assertValidLibraryArchive(archive: any): asserts archive is LibraryArchive {
  const fail = (reason: string) => {
    throw new Meteor.Error('invalid-library-archive', reason);
  };
  if (!archive || typeof archive !== 'object') fail('The file is not a library archive');
  if (archive.meta?.type !== LIBRARY_ARCHIVE_TYPE) {
    fail(`The file is not a ${LIBRARY_ARCHIVE_TYPE}`);
  }
  if (typeof archive.meta.schemaVersion !== 'number') fail('The archive has no schema version');
  if (archive.meta.schemaVersion > SCHEMA_VERSION) {
    fail('The archive is from a newer version of the app');
  }
  if (archive.meta.schemaVersion < SCHEMA_VERSION) {
    fail(`The archive uses schema version ${archive.meta.schemaVersion}; this app reads version ${SCHEMA_VERSION} only`);
  }
  const name = archive.library?.name;
  if (typeof name !== 'string' || !name.trim()) fail('The archive has no library name');
  if (name.length > STORAGE_LIMITS.name) fail('The library name is too long');
  if (!Array.isArray(archive.nodes)) fail('The archive has no list of nodes');
  if (archive.nodes.length > LIBRARY_ARCHIVE_MAX_NODES) {
    fail(`The archive has more than ${LIBRARY_ARCHIVE_MAX_NODES} nodes`);
  }

  const parentOf = new Map<string, string | undefined>();
  archive.nodes.forEach((node, index) => {
    if (!node || typeof node !== 'object') fail(`Node ${index + 1} is not an object`);
    if (typeof node._id !== 'string' || !node._id || node._id.length > 32) {
      fail(`Node ${index + 1} has no valid _id`);
    }
    if (parentOf.has(node._id)) fail(`The _id ${node._id} is used twice`);
    if (!Object.prototype.hasOwnProperty.call(propertySchemasIndex, node.type)) {
      fail(`Node ${node._id} has an unknown type: ${node.type}`);
    }
    if (node.parentId !== undefined && node.parentId !== null && typeof node.parentId !== 'string') {
      fail(`Node ${node._id} has an invalid parentId`);
    }
    parentOf.set(node._id, node.parentId || undefined);
  });

  // Every parent must be in the archive, and following parents must reach the top
  parentOf.forEach((parentId, id) => {
    if (parentId !== undefined && !parentOf.has(parentId)) {
      fail(`Node ${id} has a parent that isn't in the archive: ${parentId}`);
    }
    const seen = new Set<string>([id]);
    let current = parentId;
    while (current !== undefined) {
      if (seen.has(current)) fail(`Node ${id} is inside a loop of parents`);
      seen.add(current);
      current = parentOf.get(current);
    }
  });
}

/**
 * Create a new library owned by userId from an archive. Every node gets a new
 * _id, so the same file can be imported more than once. If any node fails the
 * property schema, nothing is kept.
 * Returns the new library's _id.
 */
// RA: async since the Meteor 3 prep
export async function importLibraryArchive(archive: unknown, userId: string): Promise<string> {
  assertValidLibraryArchive(archive);

  const libraryId = await Libraries.insertAsync({
    name: archive.library.name.trim(),
    description: archive.library.description || undefined,
    owner: userId,
    readers: [],
    writers: [],
    public: false,
  });

  const newIds = new Map<string, string>();
  archive.nodes.forEach(node => newIds.set(node._id, Random.id()));

  try {
    for (const [index, node] of archive.nodes.entries()) {
      const doc: Record<string, any> = { ...node };
      PLACEMENT_FIELDS.forEach(field => delete doc[field]);
      doc._id = newIds.get(node._id);
      doc.root = { collection: 'libraries', id: libraryId };
      if (node.parentId) {
        doc.parentId = newIds.get(node.parentId);
      } else {
        delete doc.parentId;
      }
      // Keep the file's order until the nested sets are rebuilt
      doc.left = index * 2 + 1;
      doc.right = index * 2 + 2;
      await LibraryNodes.insertAsync(doc as any);
    }
    await rebuildNestedSetsAsync(LibraryNodes, libraryId);
  } catch (e: any) {
    await removeLibaryWorkAsync(libraryId);
    throw new Meteor.Error('library-import-failed',
      `The library could not be imported: ${e?.reason || e?.message || e}`);
  }
  return libraryId;
}

export const exportLibraryArchive = new ValidatedMethod({
  name: 'libraries.exportArchive',
  validate: new SimpleSchema({
    libraryId: {
      type: String,
      max: 32,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ libraryId }: { libraryId: string }) {
    if (this.isSimulation) return;
    const library: any = await Libraries.findOneAsync(libraryId);
    await assertCopyPermissionAsync(library, this.userId);
    return getLibraryArchive(libraryId);
  },
});

export const importLibraryArchiveMethod = new ValidatedMethod({
  name: 'libraries.importArchive',
  validate: new SimpleSchema({
    archive: {
      type: Object,
      blackbox: true,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 2,
    timeInterval: 10000,
  },
  async run({ archive }: { archive: unknown }) {
    if (this.isSimulation) return;
    if (!this.userId) {
      throw new Meteor.Error('Libraries.methods.importArchive.denied',
        'You need to be logged in to import a library');
    }
    const tier = await getUserTierAsync(this.userId);
    if (!tier.paidBenefits) {
      throw new Meteor.Error('Libraries.methods.importArchive.denied',
        `The ${tier.name} tier does not allow you to import a library`);
    }
    return importLibraryArchive(archive, this.userId);
  },
});
