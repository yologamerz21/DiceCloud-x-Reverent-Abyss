import { assert } from 'chai';
import {
  createTestCreature,
  getRandomIds,
  removeAllCreaturesAndProps,
  TestCreature,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import EngineActions, { EngineAction } from '/imports/api/engine/action/EngineActions';
import applyAction from '/imports/api/engine/action/functions/applyAction';
import writeActionResults from '/imports/api/engine/action/functions/writeActionResults';
import inputProviderForTests from '/imports/api/engine/action/functions/userInput/inputProviderForTests.testFn';

// RA: after an action spends a resource, the recompute must see the spent value.
// The creature is loaded into the in-memory cache, as it is while a sheet is open.
const [creatureId, stacksId, guardId, prepareId, consumeId] = getRandomIds(5);

const creature: TestCreature = {
  _id: creatureId,
  props: [
    {
      _id: stacksId,
      type: 'attribute',
      attributeType: 'resource',
      variableName: 'stacks',
      baseValue: { calculation: '1' },
      children: [{
        type: 'effect',
        operation: 'add',
        amount: { calculation: '2 * (stacks.total - stacks.value)' },
        stats: ['guard'],
      }],
    }, {
      _id: guardId,
      type: 'attribute',
      attributeType: 'stat',
      variableName: 'guard',
      baseValue: { calculation: '5' },
    }, {
      _id: prepareId,
      type: 'action',
      name: 'Prepare',
      resources: {
        itemsConsumed: [],
        attributesConsumed: [{
          _id: consumeId,
          variableName: 'stacks',
          quantity: { calculation: '1' },
        }],
        conditions: [],
      },
    },
  ],
};

describe('Write action results', function () {
  this.timeout(8000);

  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
  });

  it('recomputes with the resource the action just spent', async function () {
    assert.equal(CreatureProperties.findOne(guardId)?.value, 5, 'guard starts at its base');

    const prop = await CreatureProperties.findOneAsync(prepareId);
    const actionId = await EngineActions.insertAsync({
      creatureId,
      results: [],
      taskCount: 0,
      task: { prop, targetIds: [] },
    } as EngineAction);
    const action = await EngineActions.findOneAsync(actionId);
    if (!action) throw 'Action is expected to exist';
    await applyAction(action, inputProviderForTests);
    await writeActionResults(action);

    assert.equal(CreatureProperties.findOne(stacksId)?.value, 0, 'the stack is spent');
    assert.equal(CreatureProperties.findOne(guardId)?.value, 7,
      'the effect sees the spent stack in the same recompute');
  });
});

// RA: removals were queued as bulk deletes that the sequential write skipped,
// so a buff remover logged the removal and removed nothing
const [buffCreatureId, buffId, buffEffectId, removerId] = getRandomIds(4);

const buffCreature: TestCreature = {
  _id: buffCreatureId,
  props: [{
    _id: buffId,
    type: 'buff',
    name: 'Blessed',
    children: [{
      _id: buffEffectId,
      type: 'effect',
      operation: 'add',
      amount: { calculation: '1' },
      stats: ['luck'],
    }, {
      _id: removerId,
      type: 'buffRemover',
      targetParentBuff: true,
      target: 'self',
    }],
  }],
};

describe('Write action results: removals', function () {
  this.timeout(8000);

  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(buffCreature);
  });

  it('removes what a buff remover removes, with its children', async function () {
    const prop = await CreatureProperties.findOneAsync(removerId);
    const actionId = await EngineActions.insertAsync({
      creatureId: buffCreatureId,
      results: [],
      taskCount: 0,
      task: { prop, targetIds: [] },
    } as EngineAction);
    const action = await EngineActions.findOneAsync(actionId);
    if (!action) throw 'Action is expected to exist';
    await applyAction(action, inputProviderForTests);
    await writeActionResults(action);

    assert.isTrue(CreatureProperties.findOne(buffId)?.removed, 'the buff is removed');
    assert.isTrue(CreatureProperties.findOne(buffEffectId)?.removed, 'its effect is removed with it');
  });
});
