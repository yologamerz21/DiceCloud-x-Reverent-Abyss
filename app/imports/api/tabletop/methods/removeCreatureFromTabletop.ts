import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import { assertUserInTabletopAsync } from './shared/tabletopPermissions';
import { assertUserHasPaidBenefitsAsync } from '/imports/api/users/patreon/tiers';
import Creatures from '/imports/api/creature/creatures/Creatures';
import updateTabletopPropCount from '/imports/api/tabletop/functions/denormalizeTabletopPropCount';
import { getCreatureAsync } from '/imports/api/engine/loadCreatures';
import { removeCreatureWorkAsync } from '/imports/api/creature/creatures/methods/removeCreature';
import { assertOwnershipAsync } from '/imports/api/creature/creatures/creaturePermissions';

const removeCreatureFromTabletop = new ValidatedMethod({

  name: 'tabletops.removeCreature',

  validate: new SimpleSchema({
    tabletopId: {
      type: String,
      max: 32,
    },
    'creatureIds': {
      type: Array,
    },
    'creatureIds.$': {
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
      throw new Meteor.Error('tabletops.removeCreature.denied',
        'You need to be logged in to remove creatures from tabletop');
    }
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    await assertUserHasPaidBenefitsAsync(this.userId);
    await assertUserInTabletopAsync(tabletopId, this.userId);

    const creaturesToRemove: any[] = [];
    const creatureIdsToClearTabletopId: string[] = [];

    for (const creatureId of creatureIds) {
      const creature = await getCreatureAsync(creatureId);
      // Make sure the creature exists and is in this tabletop
      if (!creature || creature.tabletopId !== tabletopId) continue;
      switch (creature.type) {
        // Remove character creatures from the tabletop
        case 'pc':
          creatureIdsToClearTabletopId.push(creatureId);
          break;
        // Delete non player characters and monsters
        case 'npc':
        case 'monster':
          creaturesToRemove.push(creature);
          break;
      }
    }

    // Clear tabletopId from all player characters
    if (creatureIdsToClearTabletopId.length) await Creatures.updateAsync({
      _id: { $in: creatureIdsToClearTabletopId },
      $or: [
        { writers: this.userId },
        { owner: this.userId },
      ],
    }, {
      $unset: { tabletopId: 1 },
    }, {
      multi: true,
    });

    // Remove all non player characters and monsters
    for (const creature of creaturesToRemove) {
      await assertOwnershipAsync(creature, this.userId);
      await removeCreatureWorkAsync(creature._id);
    }

    updateTabletopPropCount(tabletopId);
  },
});

export default removeCreatureFromTabletop;
