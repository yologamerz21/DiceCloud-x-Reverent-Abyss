<template lang="html">
  <div class="spell-list-form">
    <v-row dense>
      <v-col
        cols="12"
        md="6"
      >
        <computed-field
          label="Maximum prepared spells"
          hint="How many spells can be prepared"
          :model="model.maxPrepared"
          :error-messages="errors.maxPrepared"
          @change="({path, value, ack}) =>
            $emit('change', {path: ['maxPrepared', ...path], value, ack})"
        />
      </v-col>
      <v-col
        cols="12"
        md="6"
      >
        <smart-combobox
          label="Spellcasting ability"
          :value="model.ability"
          hint="Which ability is used to cast spells in this spell list"
          :items="abilityScoreList"
          :error-messages="errors.ability"
          @change="changeAbility"
        />
      </v-col>
      <v-col
        cols="12"
        md="6"
      >
        <computed-field
          label="Spell save DC"
          hint="The spell save DC of spells in this list"
          :model="model.dc"
          :error-messages="errors.dc"
          @change="({path, value, ack}) =>
            $emit('change', {path: ['dc', ...path], value, ack})"
        />
      </v-col>
      <v-col
        cols="12"
        md="6"
      >
        <computed-field
          label="Attack roll bonus"
          hint="The attack roll bonus of spell attacks made by spells in this list"
          :model="model.attackRollBonus"
          :error-messages="errors.attackRollBonus"
          @change="({path, value, ack}) =>
            $emit('change', {path: ['attackRollBonus', ...path], value, ack})"
        />
      </v-col>
    </v-row>

    <!-- RA: charge spell lists. Every name and formula here is editable sheet data -->
    <v-row dense>
      <v-col
        cols="12"
        md="6"
      >
        <smart-select
          label="Casting mode"
          :items="castingModes"
          :value="model.castingMode || 'slots'"
          :error-messages="errors.castingMode"
          :menu-props="{auto: true, lazy: true}"
          hint="Spell slots, or charges spent from an attribute"
          @change="change('castingMode', ...arguments)"
        />
      </v-col>
    </v-row>
    <v-row
      v-if="model.castingMode === 'charges'"
      dense
    >
      <v-col
        cols="12"
        md="6"
      >
        <text-field
          label="Charges attribute"
          hint="Variable name of the attribute spells spend charges from"
          placeholder="charges"
          :value="model.chargesVariable"
          :error-messages="errors.chargesVariable"
          @change="change('chargesVariable', ...arguments)"
        />
      </v-col>
      <v-col
        cols="12"
        md="6"
      >
        <text-field
          label="Charges used counter"
          hint="Optional. Variable name of a counter that charges spent are added to (forced casts don't count). Give it Ignore upper limit"
          :value="model.chargesUsedVariable"
          :error-messages="errors.chargesUsedVariable"
          @change="change('chargesUsedVariable', ...arguments)"
        />
      </v-col>
      <v-col
        cols="12"
        md="6"
      >
        <text-field
          label="Force counter"
          hint="Optional. Variable name of the counter forced casts add to, e.g. fatigue. Blank means this list can't force. Give it Ignore upper limit"
          :value="model.forceVariable"
          :error-messages="errors.forceVariable"
          @change="change('forceVariable', ...arguments)"
        />
      </v-col>
      <v-col
        cols="12"
        md="6"
      >
        <text-field
          label="Empowering resource"
          hint="Optional. Variable name of the resource that empowering a spell spends 1 of. Blank means no empowering"
          :value="model.empowerVariable"
          :error-messages="errors.empowerVariable"
          @change="change('empowerVariable', ...arguments)"
        />
      </v-col>
      <v-col
        v-if="model.forceVariable"
        cols="12"
        md="6"
      >
        <computed-field
          label="Can force"
          hint="Optional. When forcing is allowed, e.g. fatigue < 15. Blank means always"
          :model="model.canForce"
          :error-messages="errors.canForce"
          @change="({path, value, ack}) =>
            $emit('change', {path: ['canForce', ...path], value, ack})"
        />
      </v-col>
      <v-col
        v-if="model.forceVariable"
        cols="12"
        md="6"
      >
        <computed-field
          label="Force amount"
          hint="Optional. How much a forced cast adds to the force counter. Blank means the spell's cost (~chargeCost)"
          :model="model.forceAmount"
          :error-messages="errors.forceAmount"
          @change="({path, value, ack}) =>
            $emit('change', {path: ['forceAmount', ...path], value, ack})"
        />
      </v-col>
    </v-row>

    <inline-computation-field
      label="Description"
      :model="model.description"
      :error-messages="errors['description.text']"
      @change="({path, value, ack}) =>
        $emit('change', {path: ['description', ...path], value, ack})"
    />

    <form-sections
      v-if="$slots.default"
      type="spellList"
    >
      <slot />
    </form-sections>
  </div>
</template>

<script lang="js">
import propertyFormMixin from '/imports/client/ui/properties/forms/shared/propertyFormMixin';
import createListOfProperties from '/imports/client/ui/properties/forms/shared/lists/createListOfProperties';

export default {
  mixins: [propertyFormMixin],
  data() {
    return {
      castingModes: [
        { text: 'Spell slots', value: 'slots' },
        { text: 'Charges', value: 'charges' },
      ],
    };
  },
  meteor: {
    abilityScoreList() {
      return createListOfProperties({
        type: 'attribute',
        attributeType: 'ability',
      });
    },
  },
  methods: {
    changeAbility(value, ack) {
      this.$emit('change', { path: ['ability'], value, ack })
      const oldValue = this.model.ability;

      const attackRollBonus = this.model.attackRollBonus?.calculation;
      if (
        value &&
        (!attackRollBonus ||
        attackRollBonus === `proficiencyBonus + ${oldValue}.modifier`)
      ) {
        this.$emit('change', {
          path: ['attackRollBonus', 'calculation'],
          value: `proficiencyBonus + ${value}.modifier`
        });
      }

      const dc = this.model.dc?.calculation;
      if (
        value &&
        (!dc || 
        dc === `8 + proficiencyBonus + ${oldValue}.modifier`)
      ) {
        this.$emit('change', {
          path: ['dc', 'calculation'],
          value: `8 + proficiencyBonus + ${value}.modifier`
        });
      }
    }
  }
};
</script>
