import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import Creatures from '/imports/api/creature/creatures/Creatures';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import SimpleSchema from 'simpl-schema';
import simpleSchemaMixin from '/imports/api/creature/mixins/simpleSchemaMixin';

const changeAllowedLibraries = new ValidatedMethod({
  name: 'creatures.changeAllowedLibraries',
  mixins: [RateLimiterMixin, simpleSchemaMixin],
  schema: new SimpleSchema({
    _id: {
      type: String,
      max: 32,
    },
    allowedLibraries: {
      type: Array,
      optional: true,
      maxCount: 100,
    },
    'allowedLibraries.$': {
      type: String,
      max: 32,
    },
    allowedLibraryCollections: {
      type: Array,
      optional: true,
      maxCount: 100,
    },
    'allowedLibraryCollections.$': {
      type: String,
      max: 32,
    },
  }),
  rateLimit: {
    numRequests: 10,
    timeInterval: 5000,
  },
  async run({ _id, allowedLibraries, allowedLibraryCollections }) {
    let $set;
    if (allowedLibraries) {
      $set = { allowedLibraries }
    }
    if (allowedLibraryCollections) {
      if (!$set) $set = {};
      $set.allowedLibraryCollections = allowedLibraryCollections;
    }
    if (!$set) return;
    // RA: the browser's copy writes before any await; on Meteor 2.16 its simulation ends at the
    // first await. The server does the checks and the real write below.
    if (this.isSimulation) {
      Creatures.update(_id, { $set });
      return;
    }
    const creature = await Creatures.findOneAsync(_id);
    await assertEditPermissionAsync(creature, this.userId);
    await Creatures.updateAsync(_id, { $set });
  },
});

const toggleAllUserLibraries = new ValidatedMethod({
  name: 'creatures.removeLibraryLimits',
  mixins: [RateLimiterMixin, simpleSchemaMixin],
  schema: new SimpleSchema({
    _id: {
      type: String,
      max: 32,
    },
    value: {
      type: Boolean,
    },
  }),
  rateLimit: {
    numRequests: 10,
    timeInterval: 5000,
  },
  async run({ _id, value }) {
    const modifier = value ? {
      $unset: {
        allowedLibraryCollections: 1,
        allowedLibraries: 1,
      },
    } : {
      $set: {
        allowedLibraryCollections: [],
        allowedLibraries: [],
      },
    };
    // RA: the browser's copy writes before any await; on Meteor 2.16 its simulation ends at the
    // first await. The server does the checks and the real write below.
    if (this.isSimulation) {
      Creatures.update(_id, modifier);
      return;
    }
    // RA: upstream had no permission check here, so anyone could change any creature's
    // library limits
    const creature = await Creatures.findOneAsync(_id);
    await assertEditPermissionAsync(creature, this.userId);
    await Creatures.updateAsync(_id, modifier);
  },
});

export { changeAllowedLibraries, toggleAllUserLibraries };
