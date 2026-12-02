<template>
  <!-- RA: TAC's version, with the commit and branch only in the tooltip -->
  <v-tooltip
    v-if="version"
    top
    :disabled="!details"
  >
    <template #activator="{ on }">
      <span
        class="app-version"
        v-on="on"
      >{{ prefix }}{{ version.label }}</span>
    </template>
    <span>{{ details }}</span>
  </v-tooltip>
</template>

<script lang="js">
export default {
  props: {
    prefix: {
      type: String,
      default: '',
    },
  },
  data() {
    return { version: undefined };
  },
  computed: {
    details() {
      const { commit, branch } = this.version || {};
      if (!commit) return '';
      return branch ? `commit ${commit} on ${branch}` : `commit ${commit}`;
    },
  },
  mounted() {
    Meteor.call('getAppVersion', (error, version) => {
      if (!error) this.version = version;
    });
  },
};
</script>

<style scoped>
.app-version {
  cursor: default;
}
</style>
