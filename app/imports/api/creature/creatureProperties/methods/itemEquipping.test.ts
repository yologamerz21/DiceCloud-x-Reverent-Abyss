// Named so it loads after the other tests here: as the first test file, its
// imports reached LibraryNodes before Icons had finished loading
import { assert } from 'chai';
import {
  createTestCreature,
  getRandomIds,
  removeAllCreaturesAndProps,
  TestCreature,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import Creatures from '/imports/api/creature/creatures/Creatures';
import equipItem from '/imports/api/creature/creatureProperties/methods/equipItem';

// RA: equipItem called a method that no longer exists, so it marked the item
// and then failed before moving it
const [creatureId, equipmentId, carriedId, swordId] = getRandomIds(4);

const creature: TestCreature = {
  _id: creatureId,
  props: [{
    _id: equipmentId,
    type: 'folder',
    name: 'Equipment',
    tags: ['equipment'],
  }, {
    _id: carriedId,
    type: 'folder',
    name: 'Carried',
    tags: ['carried'],
  }, {
    _id: swordId,
    type: 'item',
    name: 'Sword',
  }],
};

describe('Equip item', function () {
  this.timeout(8000);

  let userId: string;
  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
    userId = (await Creatures.findOneAsync(creatureId))?.owner;
    // The permission check needs the owner to be a user
    if (!Meteor.users.findOne(userId)) Meteor.users.insert({ createdAt: new Date(), _id: userId, username: `owner-${userId}` } as any);
  });

  it('moves an equipped item into the Equipment folder', async function () {
    await (equipItem as any)._execute({ userId }, { _id: swordId, equipped: true });
    const sword = await CreatureProperties.findOneAsync(swordId);
    assert.isTrue(sword?.equipped, 'the item is equipped');
    assert.equal(sword?.parentId, equipmentId, 'the item is in the Equipment folder');
  });

  it('moves an unequipped item into the Carried folder', async function () {
    await (equipItem as any)._execute({ userId }, { _id: swordId, equipped: false });
    const sword = await CreatureProperties.findOneAsync(swordId);
    assert.isFalse(sword?.equipped, 'the item is unequipped');
    assert.equal(sword?.parentId, carriedId, 'the item is in the Carried folder');
  });
});
