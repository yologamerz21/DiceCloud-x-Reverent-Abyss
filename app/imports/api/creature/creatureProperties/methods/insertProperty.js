import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import getRootCreatureAncestor, {
  getRootCreatureAncestorAsync,
} from '/imports/api/creature/creatureProperties/getRootCreatureAncestor';
import SimpleSchema from 'simpl-schema';
import { assertEditPermission, assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import {
  fetchDocByRef, fetchDocByRefAsync, rebuildNestedSets, rebuildNestedSetsAsync,
} from '/imports/api/parenting/parentingFunctions';
import getParentByTag, { getParentByTagAsync } from './getParentByTag';
import { RefSchema } from '/imports/api/parenting/ChildSchema';

// RA: these methods run sync in the browser and async on the server (Meteor 3 prep).
// The browser's copy has to stay sync: on Meteor 2.16 a simulation ends at its first await, and
// the sheet reads the new property's id straight from `.call()`. Both copies insert the same
// docs in the same order, so they draw the same ids from the method's random stream.

function invalidParent(parentRef) {
  return new Meteor.Error('invalid-parent',
    `${parentRef.collection} is not a valid parent collection`);
}

const insertProperty = new ValidatedMethod({
  name: 'creatureProperties.insert',
  validate: new SimpleSchema({
    creatureProperty: {
      type: Object,
      blackbox: true,
    },
    parentRef: RefSchema,
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  run(args) {
    if (this.isSimulation) return simulateInsertProperty.call(this, args);
    return insertPropertyOnServer.call(this, args);
  },
});

function simulateInsertProperty({ creatureProperty, parentRef }) {
  let rootCreature;
  const parentDoc = fetchDocByRef(parentRef);

  // Check permission to edit
  if (parentRef.collection === 'creatures') {
    rootCreature = parentDoc;
  } else if (parentRef.collection === 'creatureProperties') {
    rootCreature = getRootCreatureAncestor(parentDoc);
    creatureProperty.parentId = parentDoc._id;
  } else {
    throw invalidParent(parentRef);
  }
  assertEditPermission(rootCreature, this.userId);

  creatureProperty.root = { collection: 'creatures', id: rootCreature._id };

  return insertPropertyWork(creatureProperty);
}

async function insertPropertyOnServer({ creatureProperty, parentRef }) {
  let rootCreature;
  const parentDoc = await fetchDocByRefAsync(parentRef);

  // Check permission to edit
  if (parentRef.collection === 'creatures') {
    rootCreature = parentDoc;
  } else if (parentRef.collection === 'creatureProperties') {
    rootCreature = await getRootCreatureAncestorAsync(parentDoc);
    creatureProperty.parentId = parentDoc._id;
  } else {
    throw invalidParent(parentRef);
  }
  await assertEditPermissionAsync(rootCreature, this.userId);

  creatureProperty.root = { collection: 'creatures', id: rootCreature._id };

  return insertPropertyWorkAsync(creatureProperty);
}

const insertPropertyAsChildOfTag = new ValidatedMethod({
  name: 'creatureProperties.insertAsChildOfTag',
  validate: new SimpleSchema({
    creatureProperty: {
      type: Object,
      blackbox: true,
    },
    creatureId: {
      type: String,
      max: 32,
    },
    tag: {
      type: String,
      max: 20,
    },
    tagDefaultName: {
      type: String,
      max: 20,
      optional: true,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  run(args) {
    if (this.isSimulation) return simulateInsertAsChildOfTag.call(this, args);
    return insertAsChildOfTagOnServer.call(this, args);
  },
});

function defaultFolder(tag, tagDefaultName, root) {
  return {
    type: 'folder',
    name: tagDefaultName || (tag.charAt(0).toUpperCase() + tag.slice(1)),
    tags: [tag],
    root,
  };
}

function simulateInsertAsChildOfTag({ creatureProperty, creatureId, tag, tagDefaultName }) {
  const folder = getParentByTag(creatureId, tag);
  let parentRef = folder
    ? { id: folder._id, collection: 'creatureProperties' }
    : undefined;
  let insertFolderFirst = false;

  if (!parentRef) {
    // Use the creature as the parent and mark that we need to insert the folder first later
    insertFolderFirst = true;
    parentRef = { id: creatureId, collection: 'creatures' };
  }

  // Check permission to edit
  let rootCreature;
  const parentDoc = fetchDocByRef(parentRef);
  if (parentRef.collection === 'creatures') {
    rootCreature = parentDoc;
  } else if (parentRef.collection === 'creatureProperties') {
    rootCreature = getRootCreatureAncestor(parentDoc);
  } else {
    throw invalidParent(parentRef);
  }
  assertEditPermission(rootCreature, this.userId);

  const root = { collection: 'creatures', id: rootCreature._id };

  // Add the folder first if we need to
  if (insertFolderFirst) {
    const id = CreatureProperties.insert(defaultFolder(tag, tagDefaultName, root));
    // Make the folder our new parent
    parentRef = { id, collection: 'creatureProperties' };
  }

  creatureProperty.root = root;
  creatureProperty.parentId = parentRef.id;

  return insertPropertyWork(creatureProperty);
}

async function insertAsChildOfTagOnServer({ creatureProperty, creatureId, tag, tagDefaultName }) {
  // RA: getParentByTag returns the folder doc, not a ref; upstream used the doc as the ref, so
  // this method failed whenever the tagged folder already existed. It has no callers yet.
  const folder = await getParentByTagAsync(creatureId, tag);
  let parentRef = folder
    ? { id: folder._id, collection: 'creatureProperties' }
    : undefined;
  let insertFolderFirst = false;

  if (!parentRef) {
    // Use the creature as the parent and mark that we need to insert the folder first later
    insertFolderFirst = true;
    parentRef = { id: creatureId, collection: 'creatures' };
  }

  // Check permission to edit
  let rootCreature;
  const parentDoc = await fetchDocByRefAsync(parentRef);
  if (parentRef.collection === 'creatures') {
    rootCreature = parentDoc;
  } else {
    rootCreature = await getRootCreatureAncestorAsync(parentDoc);
  }
  await assertEditPermissionAsync(rootCreature, this.userId);

  const root = { collection: 'creatures', id: rootCreature._id };

  // Add the folder first if we need to
  if (insertFolderFirst) {
    const id = await CreatureProperties.insertAsync(defaultFolder(tag, tagDefaultName, root));
    // Make the folder our new parent
    parentRef = { id, collection: 'creatureProperties' };
  }

  creatureProperty.root = root;
  creatureProperty.parentId = parentRef.id;

  return insertPropertyWorkAsync(creatureProperty);
}

export function insertPropertyWork(property) {
  delete property._id;
  property.dirty = true;
  let _id = CreatureProperties.insert(property);
  // Tree structure changed by insert, reorder the tree
  rebuildNestedSets(CreatureProperties, property.root.id);
  return _id;
}

export async function insertPropertyWorkAsync(property) {
  delete property._id;
  property.dirty = true;
  const _id = await CreatureProperties.insertAsync(property);
  // Tree structure changed by insert, reorder the tree
  await rebuildNestedSetsAsync(CreatureProperties, property.root.id);
  return _id;
}

export default insertProperty;
export { insertPropertyAsChildOfTag };
