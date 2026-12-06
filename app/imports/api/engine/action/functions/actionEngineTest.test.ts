import { assert } from 'chai';
import Creatures from '/imports/api/creature/creatures/Creatures';
import {
  createTestCreature, getRandomIds, removeAllCreaturesAndProps,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';

const timeout = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// RA: engine tests were flaky because a second, background compute of each test
// creature could still be running while the test acted on the creature
describe('Engine test helpers', function () {
  this.timeout(20000); // RA: setup builds and computes creatures; 8s was too short on a cold start
  const [creatureId] = getRandomIds(1);

  before(async function () {
    await removeAllCreaturesAndProps();
  });

  after(async function () {
    await removeAllCreaturesAndProps();
  });

  it('createTestCreature leaves no background compute running', async function () {
    await createTestCreature({
      _id: creatureId,
      props: [{
        type: 'attribute',
        attributeType: 'stat',
        variableName: 'testStat',
        baseValue: { calculation: '1' },
      }],
    });
    const computedAt = Creatures.findOne(creatureId)?.lastComputedAt?.getTime();
    assert.exists(computedAt, 'the creature should have been computed once');
    // The engine debounces observer-triggered computes by 100ms
    await timeout(400);
    const computedLaterAt = Creatures.findOne(creatureId)?.lastComputedAt?.getTime();
    assert.equal(computedLaterAt, computedAt, 'the creature was computed again in the background');
  });
});
