<template lang="html">
  <toolbar-card
    :color="model.color"
    :data-id="model._id"
    @toolbarclick="clickSpellList(model._id)"
  >
    <template slot="toolbar">
      <v-toolbar-title
        v-if="!preparingSpells"
      >
        {{ model.name }}
      </v-toolbar-title>
      <v-spacer v-if="!preparingSpells && preparedError" />
      <v-toolbar-title
        v-if="preparingSpells || preparedError"
        :class="{'error--text' : preparedError}"
      >
        {{ numPrepared }}/{{ model.maxPrepared && model.maxPrepared.value || 0 }} spells prepared
      </v-toolbar-title>
      <v-spacer />
      <v-menu
        v-if="!preparingSpells"
        bottom
        left
        transition="slide-y-transition"
        style="margin-right: -12px;"
      >
        <template #activator="{ on }">
          <v-btn
            icon
            v-on="on"
            @click.stop
          >
            <v-icon>mdi-dots-vertical</v-icon>
          </v-btn>
        </template>
        <v-list class="pa-2">
          <v-switch
            v-model="preparingSpells"
            class="ma-2"
            label="Change prepared spells"
            hide-details
          />
        </v-list>
      </v-menu>
      <v-btn
        v-else
        icon
        @click.stop="preparingSpells = false"
      >
        <v-icon>mdi-check</v-icon>
      </v-btn>
    </template>
    <!-- RA: charge spell lists show their resources above the spells -->
    <div
      v-if="isChargeList && chargeStats.length"
      class="charge-stats d-flex flex-wrap px-4 pt-2"
    >
      <div
        v-for="stat in chargeStats"
        :key="stat.label"
        class="charge-stat mr-6 mb-1"
        :data-id="`charge-stat-${stat.variableName}`"
      >
        <span class="text-caption">{{ stat.label }}</span>
        <div class="text-h6">
          {{ stat.text }}
        </div>
      </div>
    </div>
    <spell-list
      :spells="spells"
      :preparing-spells="preparingSpells"
      :group-by="isChargeList ? 'unlockLevel' : 'level'"
      :character-level="characterLevel"
    />
  </toolbar-card>
</template>

<script lang="js">
import ToolbarCard from '/imports/client/ui/components/ToolbarCard.vue';
import SpellList from '/imports/client/ui/properties/components/spells/SpellList.vue';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { getFilter } from '/imports/api/parenting/parentingFunctions';
import CreatureVariables from '/imports/api/creature/creatures/CreatureVariables';

export default {
  components: {
    ToolbarCard,
    SpellList,
  },
  props: {
    model: {
      type: Object,
      required: true,
    },
    organize: Boolean,
  },
  data() {
    return {
      preparingSpells: false,
    }
  },
  computed: {
    isChargeList() {
      return this.model.castingMode === 'charges';
    },
  },
  meteor: {
    // RA: the attributes a charge spell list names, as shown on its card
    chargeStats() {
      if (this.model.castingMode !== 'charges') return [];
      const stats = [];
      const add = (variableName, fallbackLabel, showTotal) => {
        if (!variableName) return;
        const prop = CreatureProperties.findOne({
          ...getFilter.descendantsOfRoot(this.model.root.id),
          type: 'attribute',
          variableName,
          removed: { $ne: true },
          inactive: { $ne: true },
          overridden: { $ne: true },
        });
        if (!prop) return;
        const value = prop.value ?? 0;
        const total = prop.total ?? 0;
        stats.push({
          variableName,
          label: prop.name || fallbackLabel,
          text: showTotal ? `${value} / ${total}` : `${value}`,
        });
      };
      add(this.model.chargesVariable, 'Charges', true);
      add(this.model.chargesUsedVariable, 'Charges used', false);
      add(this.model.forceVariable, 'Fatigue', false);
      add(this.model.empowerVariable, 'Empowering', true);
      return stats;
    },
    characterLevel() {
      if (this.model.castingMode !== 'charges') return undefined;
      const variables = CreatureVariables.findOne({ _creatureId: this.model.root.id });
      const level = variables?.level;
      const value = level?._propId ? CreatureProperties.findOne(level._propId)?.value : level?.value;
      return Number.isFinite(value) ? value : undefined;
    },
    spells() {
      let filter = {
        ...getFilter.descendants(this.model),
        type: 'spell',
        removed: { $ne: true },
      };
      if (this.preparingSpells) {
        filter.deactivatedByAncestor = { $ne: true };
        filter.deactivatedByToggle = { $ne: true };
      } else {
        filter.inactive = { $ne: true };
      }
      return CreatureProperties.find(filter, {
        sort: this.model.castingMode === 'charges' ? {
          unlockLevel: 1,
          left: 1,
        } : {
          level: 1,
          left: 1,
        }
      });
    },
    numPrepared() {
      return CreatureProperties.find({
        ...getFilter.descendants(this.model),
        type: 'spell',
        removed: { $ne: true },
        prepared: true,
        alwaysPrepared: { $ne: true },
        deactivatedByAncestor: { $ne: true },
        deactivatedByToggle: { $ne: true },
      }).count();
    },
    preparedError() {
      if (!this.model.maxPrepared) return;
      let numPrepared = this.numPrepared;
      let maxPrepared = this.model.maxPrepared.value || 0;
      return numPrepared !== maxPrepared
    },
  },
  methods: {
    clickSpellList(_id) {
      this.$store.commit('pushDialogStack', {
        component: 'creature-property-dialog',
        elementId: `${_id}`,
        data: { _id },
      });
    },
  }
};
</script>

<style lang="css" scoped>

</style>
