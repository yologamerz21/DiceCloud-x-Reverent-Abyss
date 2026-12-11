import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import Tabletops from '../Tabletops';
import { assertUserHasPaidBenefitsAsync } from '/imports/api/users/patreon/tiers';
import { assertUserIsTabletopOwnerAsync } from './shared/tabletopPermissions';
import Creatures from '/imports/api/creature/creatures/Creatures';

const removeTabletop = new ValidatedMethod({

  name: 'tabletops.remove',

  validate: new SimpleSchema({
    tabletopId: {
      type: String,
      max: 32,
    },
  }).validator(),

  mixins: [RateLimiterMixin],
  // @ts-expect-error Rate limit not defined
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },

  async run({ tabletopId }) {
    if (!this.userId) {
      throw new Meteor.Error('tabletops.remove.denied',
        'You need to be logged in to remove a tabletop');
    }
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    await assertUserHasPaidBenefitsAsync(this.userId);
    await assertUserIsTabletopOwnerAsync(tabletopId, this.userId);

    const removed = await Tabletops.removeAsync({
      _id: tabletopId,
    });
    // RA: upstream cleared a `tabletop` field that creatures don't have, and only on one
    // creature, so creatures kept pointing at the deleted tabletop
    await Creatures.updateAsync({
      tabletopId,
    }, {
      $unset: { tabletopId: 1 },
    }, {
      multi: true,
    });
    return removed;
  },

});

export default removeTabletop;
