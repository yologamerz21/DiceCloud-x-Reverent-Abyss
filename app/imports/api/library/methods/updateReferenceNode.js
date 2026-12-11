import { ValidatedMethod } from 'meteor/mdg:validated-method';
import SimpleSchema from 'simpl-schema';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import {
  assertDocEditPermissionAsync,
  assertViewPermission,
} from '/imports/api/sharing/sharingPermissions';
import { fetchDocByRef, fetchDocByRefAsync } from '/imports/api/parenting/parentingFunctions';

const updateReferenceNode = new ValidatedMethod({
  name: 'libraryNodes.updateReferenceNode',
  validate: new SimpleSchema({
    _id: {
      type: String,
      max: 32,
    }
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ _id }) {
    // RA: the cache is the server's to fill; the browser shows it when it arrives
    if (this.isSimulation) return;
    const userId = this.userId;
    const node = await LibraryNodes.findOneAsync(_id);
    await assertDocEditPermissionAsync(node, userId);
    await updateReferenceNodeWorkAsync(node, userId);
  },
});

function writeCache(_id, cache) {
  LibraryNodes.update(_id, { $set: { cache } }, {
    selector: { type: 'reference' },
  });
}

function updateReferenceNodeWork(node, userId) {
  let cache = {}
  if (!node.ref?.collection || !node.ref?.id) {
    writeCache(node._id, cache);
    return;
  }
  let doc, library;
  try {
    doc = fetchDocByRef(node.ref);
    if (doc.removed) throw 'Property has been deleted';
    if (doc.root.id !== node.root.id) {
      library = fetchDocByRef(doc.root);
      assertViewPermission(library, userId)
    }
  } catch (e) {
    cache = { error: e.reason || e.message || e.toString() }
    writeCache(node._id, cache);
    return;
  }
  cache = {
    node: doc,
  };
  if (library) {
    cache.library = {
      id: library._id,
      name: library.name,
    };
  }
  writeCache(node._id, cache);
}

// RA: async twin of updateReferenceNodeWork for the server. Same steps; keep the two in step.
// assertViewPermission does no lookups when the library is public or shared with the user, and
// only reads the user's roles otherwise, which is still sync until it gets a twin.
async function updateReferenceNodeWorkAsync(node, userId) {
  const write = cache => LibraryNodes.updateAsync(node._id, { $set: { cache } }, {
    selector: { type: 'reference' },
  });
  if (!node.ref?.collection || !node.ref?.id) {
    await write({});
    return;
  }
  let doc, library;
  try {
    doc = await fetchDocByRefAsync(node.ref);
    if (doc.removed) throw 'Property has been deleted';
    if (doc.root.id !== node.root.id) {
      library = await fetchDocByRefAsync(doc.root);
      assertViewPermission(library, userId)
    }
  } catch (e) {
    await write({ error: e.reason || e.message || e.toString() });
    return;
  }
  const cache = {
    node: doc,
  };
  if (library) {
    cache.library = {
      id: library._id,
      name: library.name,
    };
  }
  await write(cache);
}

export default updateReferenceNode;
export { updateReferenceNodeWork, updateReferenceNodeWorkAsync }
