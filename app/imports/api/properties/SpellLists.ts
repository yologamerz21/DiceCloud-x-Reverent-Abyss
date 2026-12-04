import SimpleSchema from 'simpl-schema';
import STORAGE_LIMITS from '/imports/constants/STORAGE_LIMITS';
import createPropertySchema from '/imports/api/properties/subSchemas/createPropertySchema';
import { TypedSimpleSchema } from '/imports/api/utility/TypedSimpleSchema';

const SpellListSchema = createPropertySchema({
  name: {
    type: String,
    optional: true,
    max: STORAGE_LIMITS.name,
  },
  description: {
    type: 'inlineCalculationFieldToCompute' as const,
    optional: true,
  },
  // Calculation of how many spells in this list can be prepared
  maxPrepared: {
    type: 'fieldToCompute' as const,
    optional: true,
  },
  // The variable name of the ability this spell relies on
  ability: {
    type: String,
    optional: true,
    max: STORAGE_LIMITS.variableName,
  },
  // Calculation of The attack roll bonus used by spell attacks in this list
  attackRollBonus: {
    type: 'fieldToCompute' as const,
    optional: true,
  },
  // Calculation of the save dc used by spells in this list
  dc: {
    type: 'fieldToCompute' as const,
    optional: true,
  },
  // RA: how spells in this list are paid for. 'slots' (or unset) is upstream's spell slots.
  // 'charges' spends a named attribute instead; see RA_FORK_CHANGES.md, "Charge spell lists"
  castingMode: {
    type: String,
    optional: true,
    allowedValues: ['slots', 'charges'] as const,
  },
  // RA: variable name of the attribute that casting spends charges from
  chargesVariable: {
    type: String,
    optional: true,
    max: STORAGE_LIMITS.variableName,
  },
  // RA: variable name of a counter that charges actually spent are added to
  chargesUsedVariable: {
    type: String,
    optional: true,
    max: STORAGE_LIMITS.variableName,
  },
  // RA: variable name of the counter forced casting adds to (e.g. fatigue).
  // Blank means this list can't force a cast
  forceVariable: {
    type: String,
    optional: true,
    max: STORAGE_LIMITS.variableName,
  },
  // RA: how much a forced cast adds to the force counter. Blank means the spell's cost (~chargeCost)
  forceAmount: {
    type: 'fieldToCompute' as const,
    optional: true,
  },
  // RA: whether forcing is allowed right now, e.g. `fatigue < 15`. Blank means always
  canForce: {
    type: 'fieldToCompute' as const,
    optional: true,
  },
  // RA: variable name of the resource that empowering a spell spends 1 of.
  // Blank means spells in this list can't be empowered
  empowerVariable: {
    type: String,
    optional: true,
    max: STORAGE_LIMITS.variableName,
  },
});

const ComputedOnlySpellListSchema = createPropertySchema({
  description: {
    type: 'computedOnlyInlineCalculationField' as const,
    optional: true,
  },
  maxPrepared: {
    type: 'computedOnlyField' as const,
    optional: true,
  },
  // Computed value determined by the ability
  abilityMod: {
    type: SimpleSchema.Integer,
    optional: true,
    removeBeforeCompute: true,
  },
  attackRollBonus: {
    type: 'computedOnlyField' as const,
    optional: true,
  },
  dc: {
    type: 'computedOnlyField' as const,
    optional: true,
  },
  forceAmount: {
    type: 'computedOnlyField' as const,
    optional: true,
  },
  canForce: {
    type: 'computedOnlyField' as const,
    optional: true,
  },
});

const ComputedSpellListSchema = TypedSimpleSchema.from({})
  .extend(SpellListSchema)
  .extend(ComputedOnlySpellListSchema);

export { SpellListSchema, ComputedOnlySpellListSchema, ComputedSpellListSchema };
