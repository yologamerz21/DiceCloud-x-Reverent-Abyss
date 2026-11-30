<template>
  <div class="d-flex flex-wrap">
    <div class="d-flex flex-column justify-center align-center ma-2">
      <!-- RA: a roll started from a stat shows that stat instead of asking again -->
      <div
        v-if="fixedStat"
        class="text-subtitle-1 font-weight-medium text-center px-2"
      >
        {{ statName }}
      </div>
      <advantage-stepper
        :value="value.advantage"
        @input="changeAdvantage"
      />
      <div style="position: relative;">
        <v-scale-transition
          origin="center center"
        >
          <vertical-hex
            v-if="value.advantage"
            id="extra-hex"
            style="position:absolute; transition: margin-left 0.3s ease;"
            :style="{marginLeft: Math.sign(value.advantage) * 24 + 'px'}"
            disable-hover
          />
        </v-scale-transition>
        <vertical-hex
          id="roll-hex"
          @click="$emit('continue')"
        >
          <div>
            Roll
          </div>
        </vertical-hex>
      </div>
    </div>
    <div
      v-if="!fixedStat"
      class="d-flex flex-column mt-4 mr-4"
    >
      <smart-select
        label="Ability"
        :items="abilityOptions"
        :value="value.abilityVariableName"
        @change="change('abilityVariableName', ...arguments)"
      />
      <smart-select
        label="Skill"
        :items="skillOptions"
        :value="value.skillVariableName"
        @change="change('skillVariableName', ...arguments)"
      />
    </div>
  </div>
</template>

<script lang="js">
import VerticalHex from '/imports/client/ui/components/VerticalHex.vue';
import AdvantageStepper from '/imports/client/ui/creature/actions/input/AdvantageStepper.vue';
import createListOfProperties from '/imports/client/ui/properties/forms/shared/lists/createListOfProperties';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';

export default {
  components: {
    VerticalHex,
    AdvantageStepper,
  },
  props: {
    /**
      advantage: number;
      skillVariableName?: string;
      abilityVariableName?: string;
      dc: number | null;
      contest?: true;
      targetSkillVariableName?: string;
      targetAbilityVariableName?: string;
    */
    value: {
      type: Object,
      required: true,
    }
  },
  data() {
    // Checks started from a skill or ability tile have no prop, only the
    // creature making the check as their target
    const creatureId = this.value.prop?.root?.id ?? this.value.targetIds?.[0];
    // RA: if the check already names its stat, keep it fixed and show its name
    const fixedVariableName = this.value.skillVariableName || this.value.abilityVariableName;
    const fixedProp = fixedVariableName && CreatureProperties.findOne({
      'root.id': creatureId,
      variableName: fixedVariableName,
      removed: { $ne: true },
    }, { fields: { name: 1 } });
    return {
      // Only skip the dropdowns if the stat is really on the creature; otherwise
      // keep them so the roll can still be pointed at the right stat
      fixedStat: !!fixedProp,
      statName: fixedProp?.name || fixedVariableName,
      abilityOptions: createListOfProperties({
        attributeType: 'ability',
        'root.id': creatureId,
      }, true),
      skillOptions: createListOfProperties({
        type: 'skill',
        'root.id': creatureId,
      }, true),
    };
  },
  methods: {
    changeAdvantage(e) {
      const newValue = { ...this.value, advantage: e };
      this.$emit('input', newValue)
    },
    change(key, value, ack) {
      const newValue = { ...this.value, [key]: value };
      this.$emit('input', newValue);
      ack();
    },
  }
};
</script>
