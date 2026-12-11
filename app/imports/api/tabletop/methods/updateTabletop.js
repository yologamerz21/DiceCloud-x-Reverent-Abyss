import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import Tabletops from '../Tabletops';
import { assertUserHasPaidBenefits, assertUserHasPaidBenefitsAsync } from '/imports/api/users/patreon/tiers';
import { assertCanEditTabletop, assertCanEditTabletopAsync } from './shared/tabletopPermissions';

const updateTabletop = new ValidatedMethod({

  name: 'tabletops.update',

  validate({ _id, path }) {
    // RA: returning false doesn't stop a ValidatedMethod, so throw
    if (!_id) throw new Meteor.Error('tabletops.update.denied', 'No tabletop given');
    if (!Array.isArray(path) || !path.length) {
      throw new Meteor.Error('tabletops.update.denied', 'No field given');
    }
    // Allowed fields
    let allowedFields = [
      'name',
      'description',
      'imageUrl',
      'public',
    ];
    if (!allowedFields.includes(path[0])) {
      throw new Meteor.Error('tabletops.update.denied',
        'This field can\'t be updated using this method');
    }
  },

  mixins: [RateLimiterMixin],
  // @ts-expect-error Rate limit not defined
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },

  async run({ _id, path, value }) {
    if (!this.userId) {
      throw new Meteor.Error('tabletops.update.denied',
        'You need to be logged in to update a tabletop');
    }
    const modifier = (value === undefined || value === null)
      ? { $unset: { [path.join('.')]: 1 } }
      : { $set: { [path.join('.')]: value } };

    // RA: write in the browser first; on Meteor 2.16 a simulation ends at the first await
    if (this.isSimulation) {
      assertUserHasPaidBenefits(this.userId);
      assertCanEditTabletop(_id, this.userId);
      Tabletops.update(_id, modifier);
      return;
    }

    await assertUserHasPaidBenefitsAsync(this.userId);
    await assertCanEditTabletopAsync(_id, this.userId);
    await Tabletops.updateAsync(_id, modifier);
  },

});

export default updateTabletop;
