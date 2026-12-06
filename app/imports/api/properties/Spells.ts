import { ActionSchema, ComputedOnlyActionSchema } from '/imports/api/properties/Actions';
import SimpleSchema from 'simpl-schema';
import STORAGE_LIMITS from '/imports/constants/STORAGE_LIMITS';
import createPropertySchema from '/imports/api/properties/subSchemas/createPropertySchema';
import { TypedSimpleSchema } from '/imports/api/utility/TypedSimpleSchema';

// RA: calculation fields must be declared through createPropertySchema, which adds the
// `calculation` sub-fields; declared anywhere else, the formula is stripped on save
const SpellSchema = createPropertySchema({
  // RA: charges this spell costs when it is in a charge spell list. A calculation, so
  // Effects can change it by tag (target field `chargeCost`). Costs below 0 count as 0
  chargeCost: {
    type: 'fieldToCompute' as const,
    optional: true,
  },
  // RA: if set, casting asks for X from 1 to this number first, and the cost can use `~x`
  maxX: {
    type: 'fieldToCompute' as const,
    optional: true,
  },
})
  .extend(ActionSchema)
  .extend(TypedSimpleSchema.from({
    name: {
      type: String,
      optional: true,
      max: STORAGE_LIMITS.name,
    },
    // If it's always prepared, it doesn't count against the number of spells
    // prepared in a spell list, and enabled should be true
    alwaysPrepared: {
      type: Boolean,
      optional: true,
    },
    prepared: {
      type: Boolean,
      optional: true,
    },
    // This spell ignores spell slot rules
    castWithoutSpellSlots: {
      type: Boolean,
      optional: true,
    },
    hasAttackRoll: {
      type: Boolean,
      optional: true,
    },
    castingTime: {
      type: String,
      optional: true,
      defaultValue: 'action',
      max: STORAGE_LIMITS.spellDetail,
    },
    range: {
      type: String,
      optional: true,
      max: STORAGE_LIMITS.spellDetail,
    },
    duration: {
      type: String,
      optional: true,
      defaultValue: 'Instantaneous',
      max: STORAGE_LIMITS.spellDetail,
    },
    verbal: {
      type: Boolean,
      optional: true,
    },
    somatic: {
      type: Boolean,
      optional: true,
    },
    concentration: {
      type: Boolean,
      optional: true,
    },
    material: {
      type: String,
      optional: true,
      max: STORAGE_LIMITS.spellDetail,
    },
    ritual: {
      type: Boolean,
      optional: true,
    },
    // RA: the character level this spell unlocks at. Spell lists group spells by it
    unlockLevel: {
      type: SimpleSchema.Integer,
      optional: true,
      min: 0,
    },
    level: {
      type: SimpleSchema.Integer,
      defaultValue: 1,
      max: 9,
      min: 0,
    },
    school: {
      type: String,
      defaultValue: 'abjuration',
      allowedValues: [
        'abjuration',
        'conjuration',
        'divination',
        'enchantment',
        'evocation',
        'illusion',
        'necromancy',
        'transmutation',
      ] as const,
    },
  }));

const ComputedOnlySpellSchema = createPropertySchema({
  chargeCost: {
    type: 'computedOnlyField' as const,
    optional: true,
  },
  maxX: {
    type: 'computedOnlyField' as const,
    optional: true,
  },
})
  .extend(ComputedOnlyActionSchema);

const ComputedSpellSchema = TypedSimpleSchema.from({})
  .extend(SpellSchema)
  .extend(ComputedOnlySpellSchema);

export { SpellSchema, ComputedOnlySpellSchema, ComputedSpellSchema };
