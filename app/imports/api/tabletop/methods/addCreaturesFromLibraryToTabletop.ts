import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import { assertUserInTabletopAsync } from './shared/tabletopPermissions';
import { assertUserHasPaidBenefitsAsync } from '/imports/api/users/patreon/tiers';
import Creatures from '/imports/api/creature/creatures/Creatures';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import { getFilter, renewDocIds } from '/imports/api/parenting/parentingFunctions';
import { reifyNodeReferencesAsync, storeLibraryNodeReferences } from '/imports/api/creature/creatureProperties/methods/insertPropertyFromLibraryNode';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import CreatureVariables from '/imports/api/creature/creatures/CreatureVariables';
import Tabletops from '/imports/api/tabletop/Tabletops';
import { assertTabletopHasPropSpace } from '/imports/api/tabletop/methods/shared/tabletopLimits'

const addCreaturesFromLibraryToTabletop = new ValidatedMethod({

  name: 'tabletops.addCreaturesFromLibraryToTabletop',

  validate: new SimpleSchema({
    'libraryNodeIds': {
      type: Array,
    },
    'libraryNodeIds.$': {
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
    numRequests: 1,
    timeInterval: 5_000,
  },

  async run({ libraryNodeIds, tabletopId }) {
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

    for (const nodeId of libraryNodeIds) {
      const creatureNode = await LibraryNodes.findOneAsync({
        _id: nodeId,
        type: 'creature',
        removed: { $ne: true },
      });

      if (!creatureNode) {
        throw new Meteor.Error(
          'Insert property from library failed',
          `No library creature with id '${nodeId}' was found`
        );
      }

      // Insert the creature
      const creatureId = await Creatures.insertAsync({
        ...creatureNode,
        _id: Random.id(),
        type: 'monster',
        tabletopId,
        owner: this.userId,
        readers: [],
        writers: [this.userId],
        public: false,
        dirty: true,
        settings: {},
      });

      // Insert the creature variables
      await CreatureVariables.insertAsync({
        _creatureId: creatureId,
      });

      await insertSubProperties(creatureNode, creatureId);
    }
  },
});

async function insertSubProperties(node, creatureId: string) {
  let nodes = await LibraryNodes.find({
    ...getFilter.descendants(node),
    removed: { $ne: true },
  }).fetchAsync();

  for (const node of nodes) {
    node.root = {
      id: creatureId,
      collection: 'creatures',
    };
  }

  // Convert all references into actual nodes
  nodes = await reifyNodeReferencesAsync(nodes);

  // set libraryNodeIds
  storeLibraryNodeReferences(nodes);

  // Give the docs new IDs without breaking internal references
  renewDocIds({
    docArray: nodes,
    collectionMap: { 'libraryNodes': 'creatureProperties' }
  });

  // Insert the creature properties. mikowals:batch-insert is still sync; it needs replacing
  // before Meteor 3
  // @ts-expect-error Batch insert not defined
  if (nodes.length) CreatureProperties.batchInsert(nodes);
  return node;
}

export default addCreaturesFromLibraryToTabletop;
