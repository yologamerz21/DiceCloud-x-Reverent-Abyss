<template lang="html">
  <v-list
    two-line
    dense
    class="spell-list"
  >
    <template v-for="spell in computedSpells">
      <v-subheader
        v-if="spell.isSubheader"
        :key="`${spell.level}-header`"
        class="item"
      >
        {{ subheaderText(spell.level) }}
      </v-subheader>
      <spell-list-tile
        v-else
        :key="spell._id"
        class="item"
        :disabled="context.editPermission === false"
        :data-id="`spell-list-tile-${spell._id}`"
        :model="spell"
        :preparing-spells="preparingSpells"
        @click="clickProperty(spell._id)"
      />
    </template>
  </v-list>
</template>

<script lang="js">
import SpellListTile from '/imports/client/ui/properties/components/spells/SpellListTile.vue';
import spellsWithSubheaders from '/imports/client/ui/properties/components/spells/spellsWithSubheaders';

export default {
  components: {
    SpellListTile,
  },
  inject: {
    context: { default: {} }
  },
  props: {
    spells: {
      type: Array,
      default: () => [],
    },
    preparingSpells: Boolean,
    // RA: group by 'level' (D&D spell level) or 'unlockLevel' (character level)
    groupBy: {
      type: String,
      default: 'level',
    },
    // RA: the character's level, to mark groups that haven't unlocked yet
    characterLevel: {
      type: Number,
      default: undefined,
    },
  },
  computed: {
    levels() {
      let levels = new Set();
      this.spells.forEach(spell => levels.add(spell.level));
      return levels;
    },
    computedSpells() {
      return spellsWithSubheaders(this.spells, this.groupBy);
    },
  },
  methods: {
    subheaderText(level) {
      if (this.groupBy === 'unlockLevel') {
        if (!level) return 'Any level';
        const locked = Number.isFinite(this.characterLevel) && level > this.characterLevel;
        return `Level ${level}${locked ? ' (locked)' : ''}`;
      }
      return level === 0 ? 'Cantrips' : `Level ${level}`;
    },
    clickProperty(_id) {
      this.$store.commit('pushDialogStack', {
        component: 'creature-property-dialog',
        elementId: `spell-list-tile-${_id}`,
        data: { _id },
      });
    },
  }
}
</script>
