import { buildComputationFromProps } from '/imports/api/engine/computation/buildCreatureComputation';
import computeCreatureComputation from '/imports/api/engine/computation/computeCreatureComputation';
import type CreatureComputation from '/imports/api/engine/computation/CreatureComputation';
import { MORTALITY_HEALTH_TYPE, getMortalityVariableName } from '/imports/constants/RA_HEALTH';

/**
 * Reverent Abyss: current HP can never be above Mortality, see /imports/constants/RA_HEALTH.ts
 *
 * Actions already keep HP under Mortality when they change either one (mortalityHealth.ts).
 * This catches everything else that can lower Mortality, such as an Effect, a changed base
 * value or a property being removed or toggled. It runs after every creature computation.
 *
 * HP over the cap is lowered by raising its damage, which is saved like any other computed
 * damage, so HP stays down if Mortality later comes back up.
 */

function isActive(prop): boolean {
  return !!prop && !prop.removed && !prop.inactive && !prop.overridden;
}

/**
 * Lower every Mortality-type health property above its Mortality.
 * Returns the new damage of each property it lowered, by property id.
 */
export function capHealthToMortality(computation: CreatureComputation): Record<string, number> {
  const capped: Record<string, number> = {};
  for (const prop of computation.props as any[]) {
    if (prop.type !== 'attribute' || prop.attributeType !== MORTALITY_HEALTH_TYPE) continue;
    if (!isActive(prop)) continue;
    const mortalityProp = computation.scope[getMortalityVariableName(prop)];
    if (mortalityProp === prop || !isActive(mortalityProp)) continue;
    const mortality = mortalityProp.value;
    if (typeof mortality !== 'number' || !Number.isFinite(mortality)) continue;
    if (!(prop.value > mortality)) continue;
    prop.damage = (prop.total || 0) - mortality;
    prop.value = mortality;
    capped[prop._id] = prop.damage;
  }
  return capped;
}

/**
 * Cap HP to Mortality after a computation. If any HP was lowered, compute the creature again
 * from its original properties with the new damage, so calculations that read HP (such as an
 * Unconscious toggle) see the capped value. Returns the computation to write.
 */
export async function enforceMortalityCap(
  computation: CreatureComputation
): Promise<CreatureComputation> {
  const capped = capHealthToMortality(computation);
  if (!Object.keys(capped).length) return computation;

  const properties = computation.props.map(prop => {
    const original = computation.originalPropsById[prop._id];
    if (!(prop._id in capped)) return original;
    return { ...original, damage: capped[prop._id] };
  });
  const recomputed = buildComputationFromProps(
    properties, computation.creature, computation.variables
  );
  await computeCreatureComputation(recomputed);
  // A library could make Mortality depend on current HP, so cap again, but don't loop
  capHealthToMortality(recomputed);
  // Compare against what is really stored, so the new damage gets written
  recomputed.originalPropsById = computation.originalPropsById;
  return recomputed;
}
