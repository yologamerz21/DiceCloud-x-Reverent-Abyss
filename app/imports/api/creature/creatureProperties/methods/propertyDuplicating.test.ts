// Named so it loads after the other tests here, like itemEquipping.test.ts
import { assert } from 'chai';
import {
  createTestCreature,
  getRandomIds,
  removeAllCreaturesAndProps,
  TestCreature,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import Creatures from '/imports/api/creature/creatures/Creatures';
import duplicateProperty from '/imports/api/creature/creatureProperties/methods/duplicateProperty';

// RA: duplicating broke when the method went async (the descendants query
// wasn't awaited), and no test covered it
const [creatureId, packId, ropeId] = getRandomIds(3);

const creature: TestCreature = {
  _id: creatureId,
  props: [{
    _id: packId,
    type: 'folder',
    name: 'Pack',
    children: [{
      _id: ropeId,
      type: 'item',
      name: 'Rope',
    }],
  }],
};

describe('Duplicate property', function () {
  this.timeout(8000);

  let userId: string;
  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
    userId = (await Creatures.findOneAsync(creatureId))?.owner;
    // The permission check needs the owner to be a user
    if (!Meteor.users.findOne(userId)) Meteor.users.insert({ createdAt: new Date(), _id: userId, username: `owner-${userId}` } as any);
  });

  it('copies a property and its children', async function () {
    const copyId = await (duplicateProperty as any)._execute({ userId }, { _id: packId });
    assert.isString(copyId, 'the method returns the new id');
    assert.notEqual(copyId, packId);

    const copy = await CreatureProperties.findOneAsync(copyId);
    assert.equal(copy?.name, 'Pack', 'the copy has the same name');

    const copiedChildren = await CreatureProperties.find({
      parentId: copyId,
      removed: { $ne: true },
    }).fetchAsync();
    assert.equal(copiedChildren.length, 1, 'the child was copied');
    assert.equal(copiedChildren[0].name, 'Rope');
    assert.notEqual(copiedChildren[0]._id, ropeId, 'the child copy has a new id');

    const original = await CreatureProperties.findOneAsync(ropeId);
    assert.equal(original?.parentId, packId, 'the original child stays where it was');
  });
});
