import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import { RefSchema } from '/imports/api/parenting/ChildSchema';
import {
  assertEditPermission,
  assertEditPermissionAsync,
  assertDocEditPermission,
  assertDocEditPermissionAsync,
  assertCopyPermission,
  assertCopyPermissionAsync,
} from '/imports/api/sharing/sharingPermissions';
import {
  fetchDocByRef,
  fetchDocByRefAsync,
  getFilter,
  renewDocIds
} from '/imports/api/parenting/parentingFunctions';
import { rebuildNestedSets, rebuildNestedSetsAsync } from '/imports/api/parenting/parentingFunctions';
import Libraries from '/imports/api/library/Libraries';
import { insertManyAsync, insertManySync } from '/imports/api/utility/insertMany';
const DUPLICATE_CHILDREN_LIMIT = 500;

const copyPropertyToLibrary = new ValidatedMethod({
  name: 'creatureProperties.copyPropertyToLibrary',
  validate: new SimpleSchema({
    propId: {
      type: String,
      max: 32,
    },
    parentRef: {
      type: RefSchema,
    },
    order: {
      type: Number,
      optional: true,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 1,
    timeInterval: 5000,
  },
  // RA: sync in the browser, async on the server (Meteor 3 prep). On Meteor 2.16 a simulation
  // ends at its first await, so the browser's copy stays sync.
  run(args) {
    if (this.isSimulation) return simulateCopyToLibrary.call(this, args);
    return copyToLibraryOnServer.call(this, args);
  },
});

function simulateCopyToLibrary({ propId, parentRef }) {
  // get the new ancestry for the properties
  const parentDoc = fetchDocByRef(parentRef);

  // Check permission to edit the destination
  let rootLibrary;
  if (parentRef.collection === 'libraries') {
    rootLibrary = parentDoc;
  } else if (parentRef.collection === 'libraryNodes') {
    rootLibrary = Libraries.findOne(parentDoc.root.id)
  } else {
    throw `${parentRef.collection} is not a valid parent collection`
  }
  assertEditPermission(rootLibrary, this.userId);

  // RA: the copies go into this library, under the chosen node or at its top
  const root = { collection: 'libraries', id: rootLibrary._id };
  const parentId = parentRef.collection === 'libraryNodes' ? parentRef.id : undefined;
  const insertedRootNode = insertNodeFromProperty(propId, root, parentId, this);

  // Tree structure changed by inserts, reorder the tree
  rebuildNestedSets(LibraryNodes, rootLibrary._id);

  // Return the docId of the inserted root property
  return insertedRootNode?._id;
}

async function copyToLibraryOnServer({ propId, parentRef }) {
  // get the new ancestry for the properties
  const parentDoc = await fetchDocByRefAsync(parentRef);

  // Check permission to edit the destination
  let rootLibrary;
  if (parentRef.collection === 'libraries') {
    rootLibrary = parentDoc;
  } else if (parentRef.collection === 'libraryNodes') {
    rootLibrary = await Libraries.findOneAsync(parentDoc.root.id)
  } else {
    throw new Meteor.Error('invalid-parent',
      `${parentRef.collection} is not a valid parent collection`);
  }
  await assertEditPermissionAsync(rootLibrary, this.userId);

  // RA: the copies go into this library, under the chosen node or at its top
  const root = { collection: 'libraries', id: rootLibrary._id };
  const parentId = parentRef.collection === 'libraryNodes' ? parentRef.id : undefined;
  const insertedRootNode = await insertNodeFromPropertyAsync(propId, root, parentId, this);

  // Tree structure changed by inserts, reorder the tree
  await rebuildNestedSetsAsync(LibraryNodes, rootLibrary._id);

  // Return the docId of the inserted root property
  return insertedRootNode?._id;
}

function insertNodeFromProperty(propId, root, parentId, method) {
  // Fetch the property and its descendants, provided they have not been
  // removed
  let prop = CreatureProperties.findOne({
    _id: propId,
    removed: { $ne: true },
  });
  if (!prop) {
    if (Meteor.isClient) return;
    else {
      throw new Meteor.Error(
        'Insert property from library failed',
        `No property with id '${propId}' was found`
      );
    }
  }

  // Make sure we can edit this property
  assertDocEditPermission(prop, method.userId);

  const propCursor = CreatureProperties.find({
    ...getFilter.descendants(prop),
    removed: { $ne: true },
  });

  // Make sure there aren't too many descendants
  if (propCursor.count() > DUPLICATE_CHILDREN_LIMIT) {
    throw new Meteor.Error('Copy children limit',
      `The property has over ${DUPLICATE_CHILDREN_LIMIT} descendants and cannot be copied`);
  }

  let props = propCursor.fetch();

  // The root prop is first in the array of props
  // It must get the first generated ID to prevent flickering
  props = [prop, ...props];

  // If the docs came from a library, that library must consent to this user copying their
  // properties
  assertSourceLibraryCopyPermission(props, method);

  // Give the docs new IDs without breaking internal references
  renewDocIds({
    docArray: props,
    collectionMap: { 'creatureProperties': 'libraryNodes' }
  });

  // RA: move the copies from the creature into the library. renewDocIds only
  // remaps ids inside the copied set, so every copy still named the creature
  // as its root and the top one its parent on the creature, and nothing
  // appeared in the library
  props.forEach(doc => {
    doc.root = { ...root };
  });
  if (parentId) {
    prop.parentId = parentId;
  } else {
    delete prop.parentId;
  }

  // Order the root node
  prop.left = Number.MAX_SAFE_INTEGER - 1;
  prop.right = Number.MAX_SAFE_INTEGER;

  // Clean the props
  props = cleanProps(props);

  // Insert the props as library nodes (browser simulation, sync)
  insertManySync(LibraryNodes, props);
  return prop;
}

// RA: async twin of insertNodeFromProperty for the server. Same steps; keep the two in step.
async function insertNodeFromPropertyAsync(propId, root, parentId, method) {
  let prop = await CreatureProperties.findOneAsync({
    _id: propId,
    removed: { $ne: true },
  });
  if (!prop) {
    throw new Meteor.Error(
      'Insert property from library failed',
      `No property with id '${propId}' was found`
    );
  }

  // Make sure we can edit this property
  await assertDocEditPermissionAsync(prop, method.userId);

  const propCursor = CreatureProperties.find({
    ...getFilter.descendants(prop),
    removed: { $ne: true },
  });

  // Make sure there aren't too many descendants
  if (await propCursor.countAsync() > DUPLICATE_CHILDREN_LIMIT) {
    throw new Meteor.Error('Copy children limit',
      `The property has over ${DUPLICATE_CHILDREN_LIMIT} descendants and cannot be copied`);
  }

  let props = await propCursor.fetchAsync();

  // The root prop is first in the array of props
  // It must get the first generated ID to prevent flickering
  props = [prop, ...props];

  // If the docs came from a library, that library must consent to this user copying their
  // properties
  await assertSourceLibraryCopyPermissionAsync(props, method);

  // Give the docs new IDs without breaking internal references
  renewDocIds({
    docArray: props,
    collectionMap: { 'creatureProperties': 'libraryNodes' }
  });

  // RA: move the copies from the creature into the library (see insertNodeFromProperty)
  props.forEach(doc => {
    doc.root = { ...root };
  });
  if (parentId) {
    prop.parentId = parentId;
  } else {
    delete prop.parentId;
  }

  // Order the root node
  prop.left = Number.MAX_SAFE_INTEGER - 1;
  prop.right = Number.MAX_SAFE_INTEGER;

  // Clean the props
  props = cleanProps(props);

  // Insert the props as library nodes
  await insertManyAsync(LibraryNodes, props);
  return prop;
}

// RA: async twin of assertSourceLibraryCopyPermission, server only
async function assertSourceLibraryCopyPermissionAsync(props, method) {
  const libraryNodeIds = [];
  props.forEach(prop => {
    if (prop.libraryNodeId) libraryNodeIds.push(prop.libraryNodeId);
  });
  if (!libraryNodeIds.length) return;

  const sourceLibIds = new Set();
  const sourceNodes = await LibraryNodes.find({
    _id: { $in: libraryNodeIds }
  }, {
    fields: { root: 1 }
  }).fetchAsync();
  sourceNodes.forEach(node => {
    sourceLibIds.add(node.root.id);
  });

  const libs = await Libraries.find({
    _id: { $in: Array.from(sourceLibIds) }
  }, {
    fields: {
      name: 1,
      owner: 1,
      readers: 1,
      writers: 1,
      public: 1,
      readersCanCopy: 1,
    }
  }).fetchAsync();
  for (const lib of libs) {
    try {
      await assertCopyPermissionAsync(lib, method.userId);
    } catch (e) {
      throw new Meteor.Error('Copy permission denied',
        `One of the properties you are copying comes from ${lib.name}, which you do not have permission to copy from`);
    }
  }
}

/**
 * 
 * @param props The properties to check
 * @param userId The userId trying to copy these properties to a library
 * Checks that every property can be copied out of the library that originated it by this user
 */
function assertSourceLibraryCopyPermission(props, method) {
  // Skip on the client
  if (method.isSimulation) return;

  // Get all the library node ids that are sources for these properties
  const libraryNodeIds = [];
  props.forEach(prop => {
    if (prop.libraryNodeId) libraryNodeIds.push(prop.libraryNodeId);
  });
  if (!libraryNodeIds.length) return;

  // Get the actual library Ids that each of these source nodes came from
  const sourceLibIds = new Set();
  LibraryNodes.find({
    _id: { $in: libraryNodeIds }
  }, {
    fields: { root: 1 }
  }).forEach(node => {
    sourceLibIds.add(node.root.id);
  });

  // Assert copy permission on each of those libraries
  Libraries.find({
    _id: { $in: Array.from(sourceLibIds) }
  }, {
    fields: {
      name: 1,
      owner: 1,
      readers: 1,
      writers: 1,
      public: 1,
      readersCanCopy: 1,
    }
  }).forEach(lib => {
    try {
      assertCopyPermission(lib, method.userId);
    } catch (e) {
      throw new Meteor.Error('Copy permission denied',
        `One of the properties you are copying comes from ${lib.name}, which you do not have permission to copy from`);
    }
  });
}

export function cleanProps(props) {
  return props.map(prop => {
    let schema = LibraryNodes.simpleSchema(prop);
    return schema.clean(prop);
  });
}

export default copyPropertyToLibrary;
