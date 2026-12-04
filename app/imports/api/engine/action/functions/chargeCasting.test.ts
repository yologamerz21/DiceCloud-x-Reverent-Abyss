import { assert } from 'chai';
import {
  allLogContent,
  allUpdates,
  createTestCreature,
  getRandomIds,
  removeAllCreaturesAndProps,
  runActionById,
  TestCreature,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';
import inputProviderForTests from '/imports/api/engine/action/functions/userInput/inputProviderForTests.testFn';
import InputProvider from '/imports/api/engine/action/functions/userInput/InputProvider';
import {
  chooseChargePayment, EMPOWERED_CAST_ID, toCost,
} from '/imports/api/engine/action/functions/chargeCasting';
import { EngineAction } from '/imports/api/engine/action/EngineActions';

// RA: charge spell lists. Every number here is sheet data, not engine rules.
const [
  creatureId, chargesId, usedId, fatigueId, empowerId,
  cheapId, costlyId, discountedId, variableId, empowerSpellId, noForceSpellId, outsideId,
] = getRandomIds(12);

const [blockedCreatureId, blockedFatigueId, blockedSpellId] = getRandomIds(3);

function counter(_id: string, variableName: string, value = 0): any {
  return {
    _id,
    type: 'attribute',
    attributeType: 'utility',
    variableName,
    baseValue: { calculation: '0' },
    // A counter rises past its base by taking negative damage
    ignoreUpperLimit: true,
    damage: -value,
  };
}

function spell(_id: string, cost: string, extra = {}): any {
  return {
    _id,
    type: 'spell',
    name: `Spell costing ${cost}`,
    chargeCost: { calculation: cost },
    resources: { itemsConsumed: [], attributesConsumed: [], conditions: [] },
    ...extra,
  };
}

const chargeList: any = {
  type: 'spellList',
  name: 'Ice Draconian Spells',
  castingMode: 'charges',
  chargesVariable: 'charges',
  chargesUsedVariable: 'chargesUsed',
  forceVariable: 'fatigue',
  canForce: { calculation: 'fatigue < 15' },
  empowerVariable: 'empoweringCharges',
};

const creature: TestCreature = {
  _id: creatureId,
  props: [
    {
      _id: chargesId,
      type: 'attribute',
      attributeType: 'resource',
      variableName: 'charges',
      baseValue: { calculation: '5' },
    },
    counter(usedId, 'chargesUsed'),
    counter(fatigueId, 'fatigue'),
    {
      _id: empowerId,
      type: 'attribute',
      attributeType: 'resource',
      variableName: 'empoweringCharges',
      baseValue: { calculation: '0' },
    },
    {
      ...chargeList,
      children: [
        spell(cheapId, '3'),
        spell(costlyId, '8'),
        spell(discountedId, '1', { tags: ['draconianSpell'] }),
        spell(variableId, '2 * ~x', { maxX: { calculation: '3' } }),
      ],
    },
    {
      type: 'effect',
      operation: 'add',
      amount: { calculation: '-2' },
      targetByTags: true,
      targetTags: ['draconianSpell'],
      targetField: 'chargeCost',
    },
    {
      type: 'spellList',
      name: 'List without forcing',
      castingMode: 'charges',
      chargesVariable: 'charges',
      children: [spell(noForceSpellId, '8')],
    },
    spell(outsideId, '3', { castWithoutSpellSlots: true }),
  ],
};

const empowerCreatureId = getRandomIds(1)[0];
const [empChargesId, empId] = getRandomIds(2);
const empowerCreature: TestCreature = {
  _id: empowerCreatureId,
  props: [
    {
      _id: empChargesId,
      type: 'attribute',
      attributeType: 'resource',
      variableName: 'charges',
      baseValue: { calculation: '5' },
    },
    {
      _id: empId,
      type: 'attribute',
      attributeType: 'resource',
      variableName: 'empoweringCharges',
      baseValue: { calculation: '1' },
    },
    {
      ...chargeList,
      forceVariable: undefined,
      canForce: undefined,
      children: [spell(empowerSpellId, '2 + (~empowered ? 1 : 0)')],
    },
  ],
};

const blockedCreature: TestCreature = {
  _id: blockedCreatureId,
  props: [
    {
      type: 'attribute',
      attributeType: 'resource',
      variableName: 'charges',
      baseValue: { calculation: '1' },
    },
    counter(blockedFatigueId, 'fatigue', 15),
    { ...chargeList, children: [spell(blockedSpellId, '4')] },
  ],
};

function damageTo(action: EngineAction, propId: string) {
  return allUpdates(action)
    .filter(update => update.propId === propId)
    .reduce((sum, update) => sum + (update.inc?.damage ?? 0), 0);
}

function logText(action: EngineAction) {
  return allLogContent(action).map(c => `${c.name ?? ''} ${c.value ?? ''}`).join('\n');
}

describe('Charge casting rules', function () {
  it('rounds costs down and never below 0', function () {
    assert.equal(toCost(3), 3);
    assert.equal(toCost(2.7), 2);
    assert.equal(toCost(-1), 0);
    assert.equal(toCost('not a number'), 0);
    assert.equal(toCost(undefined), 0);
  });
  it('pays with charges when there are enough, otherwise forces or is blocked', function () {
    assert.equal(chooseChargePayment({ cost: 3, chargesLeft: 3, canForce: true }), 'charges');
    assert.equal(chooseChargePayment({ cost: 4, chargesLeft: 3, canForce: true }), 'force');
    assert.equal(chooseChargePayment({ cost: 4, chargesLeft: 3, canForce: false }), 'blocked');
    assert.equal(chooseChargePayment({ cost: 0, chargesLeft: 0, canForce: false }), 'charges');
  });
});

describe('Charge spell lists', function () {
  this.timeout(8000);

  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
    await createTestCreature(empowerCreature);
    await createTestCreature(blockedCreature);
  });

  it('spends charges and counts them as used', async function () {
    const action = await runActionById(cheapId);
    assert.equal(damageTo(action, chargesId), 3, 'spends 3 charges');
    assert.equal(damageTo(action, usedId), -3, 'adds 3 to charges used');
    assert.equal(damageTo(action, fatigueId), 0, 'no fatigue');
  });

  it('forces the cast when short: free, adds fatigue, not counted as used', async function () {
    const action = await runActionById(costlyId);
    assert.equal(damageTo(action, chargesId), 0, 'charges are untouched');
    assert.equal(damageTo(action, usedId), 0, 'forced casts are not charges used');
    assert.equal(damageTo(action, fatigueId), -8, 'adds the cost to fatigue');
  });

  it('refuses when short and the list can\'t force', async function () {
    const action = await runActionById(noForceSpellId);
    assert.equal(damageTo(action, chargesId), 0);
    assert.include(logText(action), 'Not enough');
  });

  it('refuses to force when the force condition is false', async function () {
    const action = await runActionById(blockedSpellId);
    assert.equal(damageTo(action, blockedFatigueId), 0);
    assert.include(logText(action), 'Not enough');
  });

  it('lets Effects lower the cost by tag, never below 0', async function () {
    const action = await runActionById(discountedId);
    assert.equal(damageTo(action, chargesId), 0, 'cost 1 - 2 is free');
  });

  it('asks for X and uses it in the cost', async function () {
    // The test input picks the first option, X = 1
    const action = await runActionById(variableId);
    assert.equal(damageTo(action, chargesId), 2);
  });

  it('empowers: spends an empowering charge and sets ~empowered', async function () {
    const empowerInput: InputProvider = {
      ...inputProviderForTests,
      async choose(choices) {
        const empower = choices.find(c => c._id === EMPOWERED_CAST_ID);
        return [empower ? empower._id : choices[0]._id];
      },
    };
    const action = await runActionById(empowerSpellId, [], empowerInput);
    assert.equal(damageTo(action, empId), 1, 'spends the empowering charge');
    assert.equal(damageTo(action, empChargesId), 3, 'the cost formula saw ~empowered');
  });

  it('leaves spells outside charge lists alone', async function () {
    const action = await runActionById(outsideId);
    assert.equal(damageTo(action, chargesId), 0);
  });
});
