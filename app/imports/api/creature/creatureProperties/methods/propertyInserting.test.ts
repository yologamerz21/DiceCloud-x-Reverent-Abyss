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
import insertProperty, {
  insertPropertyAsChildOfTag,
} from '/imports/api/creature/creatureProperties/methods/insertProperty';

// RA: the insert methods run async on the server (Meteor 3 prep)
const [creatureId, packId] = getRandomIds(2);

const creature: TestCreature = {
  _id: creatureId,
  props: [{
    _id: packId,
    type: 'folder',
    name: 'Pack',
    tags: ['pack'],
  }],
};

describe('Insert property', function () {
  this.timeout(8000);

  let userId: string;
  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
    userId = (await Creatures.findOneAsync(creatureId))?.owner;
    // The permission check needs the owner to be a user
    if (!Meteor.users.findOne(userId)) Meteor.users.insert({ createdAt: new Date(), _id: userId, username: `owner-${userId}` } as any);
  });

  it('inserts under a property and returns the new id', async function () {
    const id = await (insertProperty as any)._execute({ userId }, {
      creatureProperty: { type: 'note', name: 'Rope' },
      parentRef: { collection: 'creatureProperties', id: packId },
    });
    const rope = await CreatureProperties.findOneAsync(id);
    assert.equal(rope?.name, 'Rope');
    assert.equal(rope?.parentId, packId);
    assert.deepEqual(rope?.root, { collection: 'creatures', id: creatureId });
    const pack = await CreatureProperties.findOneAsync(packId);
    assert.isTrue(pack!.left < rope!.left && rope!.right < pack!.right,
      'the nested sets were rebuilt around the new property');
  });

  it('inserts at the top of the creature', async function () {
    const id = await (insertProperty as any)._execute({ userId }, {
      creatureProperty: { type: 'note', name: 'Loose note' },
      parentRef: { collection: 'creatures', id: creatureId },
    });
    const note = await CreatureProperties.findOneAsync(id);
    assert.equal(note?.name, 'Loose note');
    assert.notExists(note?.parentId);
  });

  it('refuses a user who cannot edit the creature', async function () {
    const strangerId = getRandomIds(1)[0];
    Meteor.users.insert({ createdAt: new Date(), _id: strangerId, username: `stranger-${strangerId}` } as any);
    let error;
    try {
      await (insertProperty as any)._execute({ userId: strangerId }, {
        creatureProperty: { type: 'note', name: 'Sneaky' },
        parentRef: { collection: 'creatures', id: creatureId },
      });
    } catch (e) {
      error = e;
    }
    assert.exists(error, 'the insert was refused');
    assert.notExists(await CreatureProperties.findOneAsync({ name: 'Sneaky' }));
  });

  it('inserts into the tagged folder, existing or new', async function () {
    const intoPack = await (insertPropertyAsChildOfTag as any)._execute({ userId }, {
      creatureProperty: { type: 'note', name: 'Map' },
      creatureId,
      tag: 'pack',
    });
    assert.equal((await CreatureProperties.findOneAsync(intoPack))?.parentId, packId);

    const intoNew = await (insertPropertyAsChildOfTag as any)._execute({ userId }, {
      creatureProperty: { type: 'note', name: 'Coin' },
      creatureId,
      tag: 'purse',
    });
    const coin = await CreatureProperties.findOneAsync(intoNew);
    const purse = await CreatureProperties.findOneAsync(coin!.parentId!);
    assert.equal(purse?.name, 'Purse', 'a folder was made for the tag');
    assert.include(purse?.tags, 'purse');
  });
});
