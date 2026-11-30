<template>
  <!-- RA: TAC has no paid tiers; this route stays only so old links still land somewhere -->
  <div>
    <v-layout
      column
      align-center
      justify-center
      class="text-center px-4"
    >
      <h2 style="margin: 48px 28px 16px">
        Account limit reached
      </h2>
      <p>
        Every account has the {{ tier.name }} tier:
        {{ tier.characterSlots }} characters and {{ tier.fileStorage }} MB of files.
      </p>
      <v-btn
        to="/character-list"
        color="accent"
      >
        My characters
      </v-btn>
    </v-layout>
  </div>
</template>

<script lang="js">
import { TAC_TIER } from '/imports/api/users/patreon/tiers';

export default {
  data() {
    return { tier: TAC_TIER };
  },
}
</script>
