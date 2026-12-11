import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import { assertOwnershipAsync } from '/imports/api/creature/creatures/creaturePermissions';
import Creatures from '/imports/api/creature/creatures/Creatures';
import CreatureVariables from '/imports/api/creature/creatures/CreatureVariables';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import CreatureLogs from '/imports/api/creature/log/CreatureLogs';
import Experiences from '/imports/api/creature/experience/Experiences';
import { getFilter } from '/imports/api/parenting/parentingFunctions';

function removeRelatedDocuments(creatureId) {
  CreatureVariables.remove({ _creatureId: creatureId });
  CreatureProperties.remove(getFilter.descendantsOfRoot(creatureId));
  CreatureLogs.remove({ creatureId });
  Experiences.remove({ creatureId });
}

const removeCreature = new ValidatedMethod({
  name: 'Creatures.methods.removeCreature', // DDP method name
  validate: new SimpleSchema({
    charId: {
      type: String,
      max: 32,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ charId }) {
    // RA: the browser's copy writes before any await; on Meteor 2.16 its simulation ends at the
    // first await. The server does the checks and the real write below.
    if (this.isSimulation) {
      Creatures.remove(charId);
      return;
    }
    await assertOwnershipAsync(charId, this.userId);
    this.unblock();
    await removeCreatureWorkAsync(charId);
  },
});

export function removeCreatureWork(creatureId) {
  Creatures.remove(creatureId);
  removeRelatedDocuments(creatureId);
}

// RA: async twin for server code moving off Fibers (Meteor 3 prep)
export async function removeCreatureWorkAsync(creatureId) {
  await Creatures.removeAsync(creatureId);
  await Promise.all([
    CreatureVariables.removeAsync({ _creatureId: creatureId }),
    CreatureProperties.removeAsync(getFilter.descendantsOfRoot(creatureId)),
    CreatureLogs.removeAsync({ creatureId }),
    Experiences.removeAsync({ creatureId }),
  ]);
}

export default removeCreature;
