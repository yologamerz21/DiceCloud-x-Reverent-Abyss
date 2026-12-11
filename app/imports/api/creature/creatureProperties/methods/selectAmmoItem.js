import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import SimpleSchema from 'simpl-schema';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { getRootCreatureAncestorAsync } from '/imports/api/creature/creatureProperties/getRootCreatureAncestor';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';

const selectAmmoItem = new ValidatedMethod({
  name: 'creatureProperties.selectAmmoItem',
  validate: new SimpleSchema({
    actionId: SimpleSchema.RegEx.Id,
    itemId: SimpleSchema.RegEx.Id,
    itemConsumedIndex: Number,
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ actionId, itemId, itemConsumedIndex }) {
    // RA: the browser's copy of this method writes straight away, before any await. On Meteor
    // 2.16 the simulation ends at the first await, so a write after it would be sent to the
    // server as a plain collection write and refused. The server does the checks and the real
    // write below.
    if (this.isSimulation) {
      const action = CreatureProperties.findOne(actionId);
      if (!action?.resources?.itemsConsumed?.[itemConsumedIndex]) return;
      const path = `resources.itemsConsumed.${itemConsumedIndex}.itemId`;
      CreatureProperties.update(actionId, { $set: { [path]: itemId, dirty: true } }, { selector: action });
      return;
    }
    // Permissions
    let action = await CreatureProperties.findOneAsync(actionId);
    let rootCreature = await getRootCreatureAncestorAsync(action);
    await assertEditPermissionAsync(rootCreature, this.userId);

    // Check that this index has a document to edit
    let itemConsumed = action.resources.itemsConsumed[itemConsumedIndex];
    if (!itemConsumed) {
      throw new Meteor.Error('Resouce not found',
        'Could not set ammo, because the ammo document was not found');
    }
    let itemToLink = await CreatureProperties.findOneAsync(itemId);
    if (!itemToLink) {
      throw new Meteor.Error('Item not found',
        'Could not set ammo: the item was not found');
    }
    let path = `resources.itemsConsumed.${itemConsumedIndex}.itemId`;
    await CreatureProperties.updateAsync(actionId, {
      $set: { [path]: itemId, dirty: true }
    }, {
      selector: action,
    });
  },
});

export default selectAmmoItem;
