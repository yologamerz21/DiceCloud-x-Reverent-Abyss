import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import { assertUserInTabletopAsync } from './shared/tabletopPermissions';
import { assertUserHasPaidBenefitsAsync } from '/imports/api/users/patreon/tiers';
import Creatures from '/imports/api/creature/creatures/Creatures';
import Tabletops from '/imports/api/tabletop/Tabletops';
import { assertTabletopHasPropSpace } from '/imports/api/tabletop/methods/shared/tabletopLimits';

const addCreaturesToTabletop = new ValidatedMethod({

  name: 'tabletops.addCreatures',

  validate: new SimpleSchema({
    'creatureIds': {
      type: Array,
      max: 20,
    },
    'creatureIds.$': {
      type: String,
      max: 32,
    },
    tabletopId: {
      type: String,
      max: 32,
    },
  }).validator(),

  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 10,
    timeInterval: 5000,
  },

  async run({ tabletopId, creatureIds }) {
    if (!this.userId) {
      throw new Meteor.Error('tabletops.addCreatures.denied',
        'You need to be logged in to add creatures to a tabletop');
    }
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    await assertUserHasPaidBenefitsAsync(this.userId);
    const tabletop = await Tabletops.findOneAsync(tabletopId);
    await assertUserInTabletopAsync(tabletop, this.userId);
    assertTabletopHasPropSpace(tabletop);

    await Creatures.updateAsync({
      _id: { $in: creatureIds },
      // You must have write permission for the creatures you
      $or: [
        { writers: this.userId },
        { owner: this.userId },
      ],
    }, {
      $set: { tabletopId },
    }, {
      multi: true,
    });
  },

});

export default addCreaturesToTabletop;
