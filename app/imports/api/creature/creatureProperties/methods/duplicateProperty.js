import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import { getRootCreatureAncestorAsync } from '/imports/api/creature/creatureProperties/getRootCreatureAncestor';
import {
  getFilter,
  renewDocIds
} from '/imports/api/parenting/parentingFunctions';
import { rebuildNestedSetsAsync } from '/imports/api/parenting/parentingFunctions';
import { insertManyAsync } from '/imports/api/utility/insertMany';
var snackbar;
if (Meteor.isClient) {
  snackbar = require(
    '/imports/client/ui/components/snackbars/SnackbarQueue'
  ).snackbar
}

const DUPLICATE_CHILDREN_LIMIT = 50;

const duplicateProperty = new ValidatedMethod({
  name: 'creatureProperties.duplicate',
  validate: new SimpleSchema({
    _id: {
      type: String,
      max: 32,
    }
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ _id }) {
    // RA: the browser's copy of this method writes straight away, before any await. On Meteor
    // 2.16 the simulation ends at the first await, so a write after it would be sent to the
    // server as a plain collection write and refused. The server does the checks and the real
    // write below.
    // The browser only warns when the copy will be cut short; the server makes the copies and
    // the sheet shows them when they arrive.
    if (this.isSimulation) {
      const property = CreatureProperties.findOne(_id);
      if (!property) return;
      const count = CreatureProperties.find({
        ...getFilter.descendants(property),
        removed: { $ne: true },
      }, { limit: DUPLICATE_CHILDREN_LIMIT + 1, fields: { _id: 1 } }).count();
      if (count > DUPLICATE_CHILDREN_LIMIT) {
        snackbar({
          text: `Only the first ${DUPLICATE_CHILDREN_LIMIT} children were duplicated`,
        });
      }
      return;
    }
    let property = await CreatureProperties.findOneAsync(_id);
    if (!property) throw new Meteor.Error('not-found', 'The source property was not found');

    const creature = await getRootCreatureAncestorAsync(property);

    await assertEditPermissionAsync(creature, this.userId);

    // Renew the doc ID
    const randomSrc = DDP.randomStream('duplicateProperty');
    const propertyId = randomSrc.id();
    property._id = propertyId;

    // Change the variableName so it isn't immediately overridden
    if (property.variableName) {
      property.variableName += 'Copy'
    }

    // Get all the descendants
    const nodes = await CreatureProperties.find({
      ...getFilter.descendants(property),
      removed: { $ne: true },
    }, {
      limit: DUPLICATE_CHILDREN_LIMIT + 1,
      sort: { left: 1 },
    }).fetchAsync();

    // Too many descendants: copy only the first ones
    if (nodes.length > DUPLICATE_CHILDREN_LIMIT) {
      nodes.pop();
    }

    // Give the docs new IDs without breaking internal references
    const allNodes = [property, ...nodes];
    renewDocIds({
      docArray: allNodes,
      idMap: {
        [_id]: propertyId,
        [propertyId]: propertyId,
      },
    });

    // Order the root node
    property.left = Number.MAX_SAFE_INTEGER - 1;
    property.right = Number.MAX_SAFE_INTEGER;

    // Mark the sheet as needing recompute
    property.dirty = true;

    // Insert the properties
    await insertManyAsync(CreatureProperties, allNodes);

    // Tree structure changed by inserts, reorder the tree
    await rebuildNestedSetsAsync(CreatureProperties, property.root.id);

    return propertyId;
  },
});

export default duplicateProperty;
