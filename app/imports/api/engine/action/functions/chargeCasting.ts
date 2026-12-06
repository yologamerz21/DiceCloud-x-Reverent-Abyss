import { getFromScope } from '/imports/api/creature/creatures/CreatureVariables';
import { EngineAction } from '/imports/api/engine/action/EngineActions';
import { getEffectiveActionScope } from '/imports/api/engine/action/functions/getEffectiveActionScope';
import recalculateCalculation from '/imports/api/engine/action/functions/recalculateCalculation';
import InputProvider from '/imports/api/engine/action/functions/userInput/InputProvider';
import TaskResult from '/imports/api/engine/action/tasks/TaskResult';
import applyTask from '/imports/api/engine/action/tasks/applyTask';
import { getPropertyAncestors } from '/imports/api/engine/loadCreatures';
import getPropertyTitle from '/imports/api/utility/getPropertyTitle';

/**
 * Reverent Abyss: charge spell lists.
 *
 * A spell list with castingMode 'charges' pays for its spells from an attribute the list names,
 * instead of spell slots. Every rule number lives on the sheet: the spell's cost is a calculation,
 * and the list names the attributes for charges, charges used, forcing and empowering. Leaving one
 * blank turns that part off. Max charges, regeneration, shrinking and fatigue penalties are
 * ordinary library properties that read these attributes.
 */

export const NORMAL_CAST_ID = 'cast-normally';
export const EMPOWERED_CAST_ID = 'cast-empowered';

/**
 * The nearest ancestor spell list of a spell, if that list uses charges
 */
export function getChargeSpellList(creatureId: string, prop: { _id: string, type: string }) {
  if (prop?.type !== 'spell') return undefined;
  const ancestors = getPropertyAncestors(creatureId, prop._id);
  // Ancestors may come nearest first (cache) or root first (database), so pick the deepest list
  let nearest;
  for (const ancestor of ancestors) {
    if (ancestor.type !== 'spellList' || ancestor.removed) continue;
    if (!nearest || (ancestor.left ?? 0) > (nearest.left ?? 0)) nearest = ancestor;
  }
  if (nearest?.castingMode !== 'charges') return undefined;
  return nearest;
}

/** A cost or amount as a whole number that is never negative */
export function toCost(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

/**
 * Decide how a charge cast is paid: with charges, by forcing, or not at all
 */
export function chooseChargePayment({ cost, chargesLeft, canForce }: {
  cost: number, chargesLeft: number, canForce: boolean,
}): 'charges' | 'force' | 'blocked' {
  if (cost <= chargesLeft) return 'charges';
  if (canForce) return 'force';
  return 'blocked';
}

/**
 * Pay for a spell from a charge spell list before it runs. Returns false if the spell can't be
 * cast. Pushes `~chargeCost`, `~empowered` and `~x` into the action scope for the spell's children.
 */
export async function applyChargeCost(
  action: EngineAction, prop: any, result: TaskResult, userInput: InputProvider,
): Promise<boolean> {
  const spellList = getChargeSpellList(action.creatureId, prop);
  if (!spellList) return true;
  const silenced = prop.silent;

  const addScope = (scope: Record<string, any>) => {
    result.pushScope = { ...result.pushScope, ...scope };
  };

  // Ask for X, if the spell has a variable cost
  let x = 0;
  if (prop.maxX) {
    await recalculateCalculation(prop.maxX, action, 'reduce', userInput);
    const maxX = toCost(prop.maxX.value);
    if (maxX >= 1) {
      const options = Array.from({ length: maxX }, (_, i) => ({
        _id: `x-${i + 1}`,
        type: 'note',
        name: `X = ${i + 1}`,
      }));
      const [chosen] = await userInput.choose(options);
      x = Number(chosen?.replace('x-', '')) || 1;
    }
  }
  addScope({ '~x': { value: x } });

  // Offer to empower the spell, if the list allows it and an empowering charge is left
  let empowered = false;
  let scope = await getEffectiveActionScope(action);
  const empowerProp = spellList.empowerVariable
    ? await getFromScope(spellList.empowerVariable, scope)
    : undefined;
  if (empowerProp && (empowerProp.value ?? 0) >= 1) {
    const [chosen] = await userInput.choose([
      { _id: NORMAL_CAST_ID, type: 'note', name: 'Cast normally' },
      { _id: EMPOWERED_CAST_ID, type: 'note', name: `Empower (spend 1 ${getPropertyTitle(empowerProp)})` },
    ]);
    empowered = chosen === EMPOWERED_CAST_ID;
  }
  addScope({ '~empowered': { value: empowered ? 1 : 0 } });

  // Work out the cost now X and empowering are known
  let cost = 0;
  if (prop.chargeCost) {
    await recalculateCalculation(prop.chargeCost, action, 'reduce', userInput);
    cost = toCost(prop.chargeCost.value);
  }
  addScope({ '~chargeCost': { value: cost } });

  scope = await getEffectiveActionScope(action);
  const chargesProp = spellList.chargesVariable
    ? await getFromScope(spellList.chargesVariable, scope)
    : undefined;
  const forceProp = spellList.forceVariable
    ? await getFromScope(spellList.forceVariable, scope)
    : undefined;

  let canForce = false;
  if (forceProp) {
    if (spellList.canForce?.calculation) {
      await recalculateCalculation(spellList.canForce, action, 'reduce', userInput);
      canForce = !!spellList.canForce.value;
    } else {
      canForce = true;
    }
  }

  const chargesLeft = chargesProp ? (chargesProp.value ?? 0) : 0;
  if (cost > 0 && !chargesProp && !forceProp) {
    result.appendLog({
      name: 'Error casting spell',
      value: `${getPropertyTitle(spellList)} has no charges attribute set`,
      silenced: false,
    }, [action.creatureId]);
    return false;
  }
  const payment = chooseChargePayment({ cost, chargesLeft, canForce });

  if (payment === 'blocked') {
    result.appendLog({
      name: 'Error casting spell',
      value: `Not enough ${chargesProp ? getPropertyTitle(chargesProp) : 'charges'}: ` +
        `costs ${cost}, ${chargesLeft} left`,
      silenced: false,
    }, [action.creatureId]);
    return false;
  }

  // Spend the empowering charge
  if (empowered && empowerProp) {
    await spend(action, empowerProp, 1, userInput);
  }

  if (payment === 'charges') {
    result.appendLog({
      name: empowered ? 'Empowered, casting with charges' : 'Casting with charges',
      value: `${cost}`,
      inline: true,
      silenced,
    }, [action.creatureId]);
    if (cost > 0 && chargesProp) {
      await spend(action, chargesProp, cost, userInput);
      scope = await getEffectiveActionScope(action);
      const usedProp = spellList.chargesUsedVariable
        ? await getFromScope(spellList.chargesUsedVariable, scope)
        : undefined;
      if (usedProp) await spend(action, usedProp, -cost, userInput);
    }
  } else if (forceProp) {
    // Forced: the spell is free, the force counter (e.g. fatigue) goes up instead.
    // Forced casts don't count as charges used.
    let amount = cost;
    if (spellList.forceAmount?.calculation) {
      await recalculateCalculation(spellList.forceAmount, action, 'reduce', userInput);
      amount = toCost(spellList.forceAmount.value);
    }
    result.appendLog({
      name: empowered ? 'Empowered, forcing the cast' : 'Forcing the cast',
      value: `+${amount} ${getPropertyTitle(forceProp)}`,
      inline: true,
      silenced,
    }, [action.creatureId]);
    if (amount > 0) await spend(action, forceProp, -amount, userInput);
  }
  return true;
}

// Spend (positive) from an attribute, or add (negative) to a counter attribute.
// Counters need "Ignore upper limit" set so their value can rise above their base.
function spend(action: EngineAction, targetProp: any, amount: number, userInput: InputProvider) {
  return applyTask(action, {
    targetIds: [action.creatureId],
    subtaskFn: 'damageProp',
    params: {
      operation: 'increment',
      value: amount,
      targetProp,
    },
  }, userInput);
}
