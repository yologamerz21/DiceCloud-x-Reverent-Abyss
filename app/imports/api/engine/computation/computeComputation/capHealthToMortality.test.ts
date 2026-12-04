import { assert } from 'chai';
import { buildComputationFromProps } from '/imports/api/engine/computation/buildCreatureComputation';
import computeCreatureComputation from '/imports/api/engine/computation/computeCreatureComputation';
import { enforceMortalityCap } from './capHealthToMortality';
import clean from '/imports/api/engine/computation/utility/cleanProp.testFn';

// True Max 50, Mortality based on it, and a calculation that reads current HP
function props({ hpDamage = 0, mortalityEffect = 0, mortalityVariableName = undefined as string | undefined } = {}) {
  const mortalityVar = mortalityVariableName || 'mortality';
  const list: any[] = [
    clean({
      _id: 'hpId',
      type: 'attribute',
      attributeType: 'mortalityHealth',
      variableName: 'hitPoints',
      mortalityVariableName,
      baseValue: { calculation: '50' },
      damage: hpDamage,
      left: 1,
      right: 2,
    }),
    clean({
      _id: 'mortalityId',
      type: 'attribute',
      attributeType: 'resource',
      variableName: mortalityVar,
      baseValue: { calculation: 'hitPoints.total' },
      left: 3,
      right: 4,
    }),
    clean({
      _id: 'readsHpId',
      type: 'attribute',
      attributeType: 'utility',
      variableName: 'readsHp',
      baseValue: { calculation: 'hitPoints.value' },
      left: 5,
      right: 6,
    }),
  ];
  if (mortalityEffect) {
    list.push(clean({
      _id: 'curseId',
      type: 'effect',
      operation: 'add',
      amount: { calculation: `${mortalityEffect}` },
      stats: [mortalityVar],
      left: 7,
      right: 8,
    }));
  }
  return list;
}

async function compute(properties) {
  const computation = buildComputationFromProps(properties, undefined as any, {});
  await computeCreatureComputation(computation);
  return enforceMortalityCap(computation);
}

describe('Reverent Abyss: HP capped by Mortality after computing', function () {
  it('leaves HP alone when it is at or below Mortality', async function () {
    const computation = await compute(props({ hpDamage: 5 }));
    const hp = computation.propsById['hpId'];
    assert.equal(hp.value, 45);
    assert.equal(hp.damage, 5);
  });

  it('pulls HP down to Mortality lowered by an Effect', async function () {
    const computation = await compute(props({ mortalityEffect: -20 }));
    const hp = computation.propsById['hpId'];
    assert.equal(computation.propsById['mortalityId'].value, 30);
    assert.equal(hp.value, 30);
    assert.equal(hp.damage, 20, 'the cap is stored as damage');
    assert.equal(hp.total, 50, 'True Maximum is unchanged');
  });

  it('gives calculations that read HP the capped value', async function () {
    const computation = await compute(props({ mortalityEffect: -20 }));
    assert.equal(computation.propsById['readsHpId'].value, 30);
    assert.equal(computation.scope['hitPoints'].value, 30);
  });

  it('writes the new damage, compared with what is stored', async function () {
    const computation = await compute(props({ mortalityEffect: -20 }));
    assert.equal(computation.originalPropsById['hpId'].damage, 0);
  });

  it('keeps HP that is already below the lowered Mortality', async function () {
    const computation = await compute(props({ hpDamage: 35, mortalityEffect: -20 }));
    assert.equal(computation.propsById['hpId'].value, 15);
  });

  it('uses the Mortality attribute the HP property names', async function () {
    const computation = await compute(props({
      mortalityEffect: -10, mortalityVariableName: 'lifeline',
    }));
    assert.equal(computation.propsById['hpId'].value, 40);
  });

  it('caps negative Mortality too', async function () {
    const computation = await compute(props({ mortalityEffect: -60 }));
    const mortality = computation.propsById['mortalityId'].value;
    assert.equal(computation.propsById['hpId'].value, mortality);
  });
});
