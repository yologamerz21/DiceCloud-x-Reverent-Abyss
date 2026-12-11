import { assert } from 'chai';
import {
  createTestCreature,
  getRandomIds,
  removeAllCreaturesAndProps,
  TestCreature,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import Creatures from '/imports/api/creature/creatures/Creatures';
import EngineActions from '/imports/api/engine/action/EngineActions';
import { insertAction } from '/imports/api/engine/action/methods/insertAction';
import { runAction } from '/imports/api/engine/action/methods/runAction';

// RA: action results are worked out on the server. Results sent by the client
// used to be written as they were, to any property they named
const [creatureId, victimId, victimHpId, noteId] = getRandomIds(4);

const creature: TestCreature = {
  _id: creatureId,
  props: [{
    _id: noteId,
    type: 'note',
    name: 'Harmless note',
  }],
};

const victim: TestCreature = {
  _id: victimId,
  props: [{
    _id: victimHpId,
    type: 'attribute',
    attributeType: 'stat',
    variableName: 'guard',
    baseValue: { calculation: '5' },
  }],
};

const forgedResults = [{
  propId: noteId,
  targetIds: [],
  mutations: [{
    targetIds: [victimId],
    updates: [{ propId: victimHpId, type: 'attribute', set: { damage: 5 } }],
  }],
}];

describe('Action methods', function () {
  this.timeout(8000);

  let userId: string;
  beforeEach(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
    await createTestCreature(victim);
    userId = (await Creatures.findOneAsync(creatureId))?.owner;
    // The permission check needs the owner to be a user
    if (!Meteor.users.findOne(userId)) Meteor.users.insert({ createdAt: new Date(), _id: userId, username: `owner-${userId}` } as any);
  });

  it('insertAction drops results sent by the client', async function () {
    const note = await CreatureProperties.findOneAsync(noteId);
    const actionId = (insertAction as any)._execute({ userId }, {
      action: {
        creatureId,
        results: forgedResults,
        taskCount: 0,
        task: { prop: note, targetIds: [] },
      },
    });
    const action = await EngineActions.findOneAsync(actionId);
    assert.deepEqual(action?.results, [], 'the stored action has no results');
  });

  it('runAction ignores results already on the stored action', async function () {
    const note = await CreatureProperties.findOneAsync(noteId);
    const actionId = await EngineActions.insertAsync({
      creatureId,
      results: forgedResults,
      taskCount: 0,
      task: { prop: note, targetIds: [] },
    } as any);
    await (runAction as any)._execute({ userId }, { actionId, decisions: [] });
    const hp = await CreatureProperties.findOneAsync(victimHpId);
    assert.isNotOk(hp?.damage, 'the forged damage was not written');
    assert.equal(hp?.value, 5, 'the other creature is untouched');
  });
});
