import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import SimpleSchema from 'simpl-schema';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { getRootCreatureAncestorAsync } from '/imports/api/creature/creatureProperties/getRootCreatureAncestor';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';

const adjustQuantity = new ValidatedMethod({
  name: 'creatureProperties.adjustQuantity',
  validate: new SimpleSchema({
    _id: SimpleSchema.RegEx.Id,
    operation: {
      type: String,
      allowedValues: ['set', 'increment']
    },
    value: Number,
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ _id, operation, value }) {
    // RA: the browser's copy of this method writes straight away, before any await. On Meteor
    // 2.16 the simulation ends at the first await, so a write after it would be sent to the
    // server as a plain collection write and refused. The server does the checks and the real
    // write below.
    if (this.isSimulation) {
      const property = CreatureProperties.findOne(_id);
      if (!property) return;
      if (operation === 'set') {
        CreatureProperties.update(_id, { $set: { quantity: value, dirty: true } }, { selector: property });
      } else if (operation === 'increment') {
        const change = Math.max(-value, -(property.quantity || 0));
        CreatureProperties.update(_id, { $inc: { quantity: change }, $set: { dirty: true } }, { selector: property });
      }
      return;
    }
    // Permissions
    let property = await CreatureProperties.findOneAsync(_id);
    let rootCreature = await getRootCreatureAncestorAsync(property);
    await assertEditPermissionAsync(rootCreature, this.userId);

    // Do work
    await adjustQuantityWork({ property, operation, value });
  },
});

export async function adjustQuantityWork({ property, operation, value }) {
  // Check if property has quantity
  let schema = CreatureProperties.simpleSchema(property);
  if (!schema.allowsKey('quantity')) {
    throw new Meteor.Error(
      'Adjust quantity failed',
      `Property of type "${property.type}" doesn't have a quantity`
    );
  }
  if (operation === 'set') {
    await CreatureProperties.updateAsync(property._id, {
      $set: { quantity: value, dirty: true }
    }, {
      selector: property
    });
  } else if (operation === 'increment') {
    // value here is 'damage'
    value = -value;
    let currentQuantity = property.quantity;
    if (currentQuantity + value < 0) value = -currentQuantity;
    await CreatureProperties.updateAsync(property._id, {
      $inc: { quantity: value },
      $set: { dirty: true }
    }, {
      selector: property
    });
  }
}

export default adjustQuantity;
