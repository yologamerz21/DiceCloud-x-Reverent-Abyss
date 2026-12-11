import { ValidatedMethod } from 'meteor/mdg:validated-method';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import { moveDocWithinRoot } from '/imports/api/parenting/parentingFunctions';
import { getRootCreatureAncestorAsync } from '/imports/api/creature/creatureProperties/getRootCreatureAncestor';
import BUILT_IN_TAGS from '/imports/constants/BUILT_IN_TAGS';
import { getParentByTagAsync } from './getParentByTag';

/**
 * Where an item goes when it is equipped or unequipped: the end of the folder with the tag, or the
 * end of the sheet when there is no such folder. Undefined when it is already there.
 */
async function destinationOf(item, folder) {
  if (folder) {
    const itemInFolder = folder.left < item.left && item.right < folder.right;
    const folderInItem = item.left < folder.left && folder.right < item.right;
    if (itemInFolder || folderInItem) return undefined;
    return folder.right - 0.5;
  }
  const last = await CreatureProperties.findOneAsync({
    'root.id': item.root.id,
  }, {
    sort: { right: -1 },
    fields: { right: 1 },
  });
  if (!item.parentId && last?.right === item.right) return undefined;
  return (last?.right ?? item.right) + 0.5;
}

function markEquipped(_id, equipped) {
  return CreatureProperties.updateAsync(_id, {
    $set: { equipped, dirty: true },
  }, {
    selector: { type: 'item' },
  });
}

// Equipping or unequipping an item will also change its parent
const equipItem = new ValidatedMethod({
  name: 'creatureProperties.equip',
  validate({ _id, equipped }) {
    if (!_id) throw new Meteor.Error('No _id', '_id is required');
    if (equipped !== true && equipped !== false) {
      throw new Meteor.Error('No equipped', 'equipped is required to be true or false');
    }
  },
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ _id, equipped }) {
    // RA: the browser's copy of this method writes straight away, before any await. On Meteor
    // 2.16 the simulation ends at the first await, so a write after it would be sent to the
    // server as a plain collection write and refused. The server does the checks and the real
    // write below.
    // The sheet's copy only marks the item; the server moves it, since the move rewrites the
    // positions of much of the sheet
    if (this.isSimulation) {
      const item = CreatureProperties.findOne(_id, { fields: { type: 1 } });
      if (item?.type !== 'item') return;
      CreatureProperties.update(_id, { $set: { equipped, dirty: true } }, { selector: { type: 'item' } });
      return;
    }
    let item = await CreatureProperties.findOneAsync(_id);
    if (!item) throw new Meteor.Error('not-found', 'Item not found');
    if (item.type !== 'item') throw new Meteor.Error('wrong type',
      'Equip and unequip can only be performed on items');
    let creature = await getRootCreatureAncestorAsync(item);
    await assertEditPermissionAsync(creature, this.userId);

    // Move the item to the end of the Equipment or Carried folder. This used to call
    // organizeDoc, which organizeMethods no longer exports: the method failed at this point after
    // marking the item, so the item never moved.
    const tag = equipped ? BUILT_IN_TAGS.equipment : BUILT_IN_TAGS.carried;
    const newPosition = await destinationOf(item, await getParentByTagAsync(creature._id, tag));
    if (newPosition !== undefined) {
      await moveDocWithinRoot(item, CreatureProperties, newPosition);
    }

    // Mark the item after the move: the move writes to the database directly, and this ordinary
    // update is what makes the creature's observers look again and recompute with the item in
    // its new place
    await markEquipped(_id, equipped);
  },
});

export default equipItem;
