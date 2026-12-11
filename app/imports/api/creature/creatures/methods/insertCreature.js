import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import simpleSchemaMixin from '/imports/api/creature/mixins/simpleSchemaMixin';
import Creatures, { CreatureSchema } from '/imports/api/creature/creatures/Creatures';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import defaultCharacterProperties from '/imports/api/creature/creatures/defaultCharacterProperties';
import { insertFromLibraryNodeOnServer } from '/imports/api/creature/creatureProperties/methods/insertPropertyFromLibraryNode';
import { assertHasCharactersSlotsAsync } from '/imports/api/creature/creatures/methods/assertHasCharacterSlots';
import getSlotFillFilter from '/imports/api/creature/creatureProperties/methods/getSlotFillFilter';
import { getCreatureLibraryIdsAsync } from '/imports/api/library/getCreatureLibraryIds';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import { insertExperienceForCreatureAsync } from '/imports/api/creature/experience/Experiences';
import SimpleSchema from 'simpl-schema';

const insertCreature = new ValidatedMethod({
  name: 'creatures.insertCreature',
  mixins: [RateLimiterMixin, simpleSchemaMixin],
  validate: CreatureSchema.pick(
    'name',
    'gender',
    'alignment',
    'allowedLibraries',
    'allowedLibraryCollections',
  ).extend({
    'startingLevel': {
      type: SimpleSchema.Integer,
      min: 0,
    },
  }).validator(),
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },

  async run({ name, gender, alignment, startingLevel,
    allowedLibraries, allowedLibraryCollections }) {
    const userId = this.userId
    if (!userId) {
      throw new Meteor.Error('Creatures.methods.insert.denied',
        'You need to be logged in to insert a creature');
    }

    // RA: no browser copy. The new character opens from the id the server returns, and on Meteor
    // 2.16 a simulation would end at the first await.
    if (this.isSimulation) return;

    await assertHasCharactersSlotsAsync(userId);

    // Create the creature document
    let creatureId = await Creatures.insertAsync({
      owner: userId,
      name,
      gender,
      alignment,
      type: 'pc',
      allowedLibraries,
      allowedLibraryCollections,
      settings: {},
      readers: [],
      writers: [],
      public: false,
    });

    // Insert experience to get character to starting level
    if (startingLevel) {
      await insertExperienceForCreatureAsync({
        experience: {
          name: 'Starting level',
          levels: startingLevel,
          creatureId
        },
        creatureId,
      });
    }

    // Insert the default properties
    // Not batchInsert because we want the properties cleaned by the schema
    // One at a time, in order
    let baseId, rulesetSlot;
    for (const prop of defaultCharacterProperties(creatureId)) {
      const id = await CreatureProperties.insertAsync(prop);
      if (prop.name === 'Ruleset') {
        baseId = id;
        rulesetSlot = prop;
      }
    }

    // If the user only has a single ruleset subscribed, use it by default
    await insertDefaultRuleset(creatureId, baseId, userId, rulesetSlot);

    return creatureId;
  },
});

// If the user only has a single ruleset subscribed, insert it by default
async function insertDefaultRuleset(creatureId, baseId, userId, slot) {
  const libraryIds = await getCreatureLibraryIdsAsync(creatureId, userId);
  const filter = getSlotFillFilter({ slot, libraryIds });
  const fillers = await LibraryNodes.find(filter, { fields: { _id: 1 }, limit: 2 }).fetchAsync();
  if (fillers.length === 1) {
    const ruleset = fillers[0];
    // RA: straight to the server work, so the user id doesn't rely on a nested method call
    // keeping its context across awaits
    await insertFromLibraryNodeOnServer.call({ userId }, {
      nodeIds: [ruleset._id],
      parentRef: { id: baseId, collection: 'creatureProperties' },
    });
  }
}

export default insertCreature;
