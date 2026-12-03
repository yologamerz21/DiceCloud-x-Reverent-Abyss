import { assert } from 'chai';
import {
  createTestCreature,
  getRandomIds,
  removeAllCreaturesAndProps,
  TestCreature,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';
import { applyDamageMultipliers } from '/imports/api/engine/action/applyProperties/applyDamageProperty';

// RA: the target's id was read as if it were the creature, so no immunity,
// resistance or vulnerability ever applied
const [creatureId] = getRandomIds(1);

const creature: TestCreature = {
  _id: creatureId,
  props: [{
    type: 'damageMultiplier',
    damageTypes: ['fire'],
    value: 0.5,
  }, {
    type: 'damageMultiplier',
    damageTypes: ['cold'],
    value: 2,
  }, {
    type: 'damageMultiplier',
    damageTypes: ['poison'],
    value: 0,
  }],
};

describe('Damage multipliers', function () {
  this.timeout(8000);

  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
  });

  const damage = (damageType: string, logValue: string[] = []) => applyDamageMultipliers({
    targetId: creatureId,
    damage: 10,
    damageProp: { type: 'damage', damageType, tags: [] },
    logValue,
  });

  it('halves damage the target resists', function () {
    const logValue: string[] = [];
    assert.equal(damage('fire', logValue), 5);
    assert.include(logValue, 'Resistant to fire damage');
  });

  it('doubles damage the target is vulnerable to', function () {
    assert.equal(damage('cold'), 20);
  });

  it('ignores damage the target is immune to', function () {
    assert.equal(damage('poison'), 0);
  });

  it('leaves other damage alone', function () {
    assert.equal(damage('slashing'), 10);
  });
});
