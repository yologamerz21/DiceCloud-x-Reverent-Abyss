import { assert } from 'chai';
import {
  createTestCreature,
  getRandomIds,
  removeAllCreaturesAndProps,
  TestCreature,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import Creatures from '/imports/api/creature/creatures/Creatures';
import updateCreature from '/imports/api/creature/creatures/methods/updateCreature';
import removeCreature from '/imports/api/creature/creatures/methods/removeCreature';
import { toggleAllUserLibraries } from '/imports/api/creature/creatures/methods/changeAllowedLibraries';

// RA: creature methods run async on the server (Meteor 3 prep)
const [creatureId, noteId, strangerId] = getRandomIds(3);

const creature: TestCreature = {
  _id: creatureId,
  props: [{
    _id: noteId,
    type: 'note',
    name: 'Backstory',
  }],
};

async function refused(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

describe('Creature methods', function () {
  this.timeout(8000);

  let userId: string;
  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
    userId = (await Creatures.findOneAsync(creatureId))?.owner;
    // The permission checks need real users
    if (!Meteor.users.findOne(userId)) Meteor.users.insert({ createdAt: new Date(), _id: userId, username: `owner-${userId}` } as any);
    if (!Meteor.users.findOne(strangerId)) Meteor.users.insert({ createdAt: new Date(), _id: strangerId, username: `stranger-${strangerId}` } as any);
  });

  it('updates an allowed field for the owner', async function () {
    await (updateCreature as any)._execute({ userId }, { _id: creatureId, path: ['name'], value: 'Renamed' });
    assert.equal((await Creatures.findOneAsync(creatureId))?.name, 'Renamed');
  });

  it('refuses an update from a stranger', async function () {
    const error = await refused(() => (updateCreature as any)._execute(
      { userId: strangerId }, { _id: creatureId, path: ['name'], value: 'Hijacked' }
    ));
    assert.exists(error);
    assert.equal((await Creatures.findOneAsync(creatureId))?.name, 'Renamed');
  });

  it('refuses a stranger changing library limits', async function () {
    // RA: upstream had no permission check on this method
    const error = await refused(() => (toggleAllUserLibraries as any)._execute(
      { userId: strangerId }, { _id: creatureId, value: false }
    ));
    assert.exists(error);
    assert.notExists((await Creatures.findOneAsync(creatureId))?.allowedLibraries);
  });

  it('lets the owner change library limits', async function () {
    await (toggleAllUserLibraries as any)._execute({ userId }, { _id: creatureId, value: false });
    assert.deepEqual((await Creatures.findOneAsync(creatureId))?.allowedLibraries, []);
  });

  it('removes the creature and its properties for the owner only', async function () {
    const error = await refused(() => (removeCreature as any)._execute(
      { userId: strangerId, unblock() { /* not a real connection */ } }, { charId: creatureId }
    ));
    assert.exists(error, 'a stranger cannot remove it');
    assert.exists(await Creatures.findOneAsync(creatureId));

    await (removeCreature as any)._execute(
      { userId, unblock() { /* not a real connection */ } }, { charId: creatureId }
    );
    assert.notExists(await Creatures.findOneAsync(creatureId));
    assert.notExists(await CreatureProperties.findOneAsync(noteId), 'its properties went with it');
  });
});
