import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import SimpleSchema from 'simpl-schema';
import SharingSchema from '/imports/api/sharing/SharingSchema';
import simpleSchemaMixin from '/imports/api/creature/mixins/simpleSchemaMixin';
import { assertEditPermissionAsync, assertOwnership } from '/imports/api/sharing/sharingPermissions';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import { getUserTier, getUserTierAsync } from '/imports/api/users/patreon/tiers'
import STORAGE_LIMITS from '/imports/constants/STORAGE_LIMITS';
import { getFilter } from '/imports/api/parenting/parentingFunctions';

/**
 * Libraries are trees of library nodes where each node represents a character
 * property.
 *
 * Libraries can be shared, have multiple readers and writers, and can be
 * subscribed to.
 *
 * Permissions to library nodes are controlled by the libraries they belong to.
 */
let Libraries = new Mongo.Collection('libraries');

let LibrarySchema = new SimpleSchema({
  name: {
    type: String,
    max: STORAGE_LIMITS.name,
  },
  description: {
    type: String,
    optional: true,
    max: STORAGE_LIMITS.summary,
  },
  showInMarket: {
    index: 1,
    type: Boolean,
    optional: true,
  },
  subscriberCount: {
    index: 1,
    type: Number,
    optional: true,
  },
});

LibrarySchema.extend(SharingSchema);

Libraries.attachSchema(LibrarySchema);

export default Libraries;

const insertLibrary = new ValidatedMethod({
  name: 'libraries.insert',
  mixins: [
    simpleSchemaMixin,
  ],
  // RA: only the name and description. Every other field (sharing,
  // showInMarket, subscriberCount) is set by its own method, which checks who
  // may set it; the client could send them all here
  schema: LibrarySchema.pick('name', 'description'),
  schemaValidatorOptions: { clean: true, filter: true },
  // RA: sync in the browser, async on the server (Meteor 3 prep). The library list reads the new
  // id straight from `.call()`, so the browser's copy stays sync; both draw the same id.
  run({ name, description }) {
    if (!this.userId) {
      throw new Meteor.Error('Libraries.methods.insert.denied',
        'You need to be logged in to insert a library');
    }
    if (this.isSimulation) {
      assertTierAllowsLibraries(getUserTier(this.userId));
      return Libraries.insert({ name, description, owner: this.userId });
    }
    return (async () => {
      assertTierAllowsLibraries(await getUserTierAsync(this.userId));
      return Libraries.insertAsync({ name, description, owner: this.userId });
    })();
  },
});

function assertTierAllowsLibraries(tier) {
  if (!tier.paidBenefits) {
    throw new Meteor.Error('Libraries.methods.insert.denied',
      `The ${tier.name} tier does not allow you to insert a library`);
  }
}

// RA: shared body of the library field updates. The browser writes straight away, before any
// await (Meteor 2.16 simulation); the server checks edit permission and writes.
async function updateLibraryField(method, _id, $set) {
  if (method.isSimulation) {
    Libraries.update(_id, { $set });
    return;
  }
  const library = await Libraries.findOneAsync(_id);
  await assertEditPermissionAsync(library, method.userId);
  await Libraries.updateAsync(_id, { $set });
}

const updateLibraryName = new ValidatedMethod({
  name: 'libraries.updateName',
  validate: new SimpleSchema({
    _id: {
      type: String,
      regEx: SimpleSchema.RegEx.id
    },
    name: {
      type: String,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  run({ _id, name }) {
    return updateLibraryField(this, _id, { name });
  },
});

const updateLibraryDescription = new ValidatedMethod({
  name: 'libraries.updateDescription',
  validate: new SimpleSchema({
    _id: {
      type: String,
      regEx: SimpleSchema.RegEx.id
    },
    description: {
      type: String,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  run({ _id, description }) {
    return updateLibraryField(this, _id, { description });
  },
});

const updateLibraryShowInMarket = new ValidatedMethod({
  name: 'libraries.updateShowInMarket',
  validate: new SimpleSchema({
    _id: {
      type: String,
      regEx: SimpleSchema.RegEx.id
    },
    value: {
      type: Boolean,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  run({ _id, value }) {
    return updateLibraryField(this, _id, { showInMarket: value });
  },
});

const removeLibrary = new ValidatedMethod({
  name: 'libraries.remove',
  validate: new SimpleSchema({
    _id: {
      type: String,
      regEx: SimpleSchema.RegEx.id
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ _id }) {
    // RA: the browser's copy writes before any await; on Meteor 2.16 its simulation ends at the
    // first await. The server does the checks and the real write below.
    if (this.isSimulation) {
      Libraries.remove(_id);
      return;
    }
    const library = await Libraries.findOneAsync(_id);
    assertOwnership(library, this.userId);
    this.unblock();
    await removeLibaryWorkAsync(_id);
  }
});

export function removeLibaryWork(libraryId) {
  Libraries.remove(libraryId);
  LibraryNodes.remove(getFilter.descendantsOfRoot(libraryId));
}

// RA: async twin for server code moving off Fibers (Meteor 3 prep)
export async function removeLibaryWorkAsync(libraryId) {
  await Libraries.removeAsync(libraryId);
  await LibraryNodes.removeAsync(getFilter.descendantsOfRoot(libraryId));
}

export { LibrarySchema, insertLibrary, updateLibraryName, updateLibraryDescription, updateLibraryShowInMarket, removeLibrary };
