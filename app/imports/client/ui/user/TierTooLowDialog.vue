<template lang="html">
  <!-- RA: TAC has no paid tiers; this explains the account limit instead of selling Patreon -->
  <dialog-base>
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
    </v-layout>
    <v-spacer slot="actions" />
    <v-btn
      slot="actions"
      text
      @click="$store.dispatch('popDialogStack')"
    >
      Close
    </v-btn>
  </dialog-base>
</template>

<script lang="js">
import { TAC_TIER } from '/imports/api/users/patreon/tiers';
import DialogBase from '/imports/client/ui/dialogStack/DialogBase.vue';

export default {
  components: {
    DialogBase,
  },
  data() {
    return { tier: TAC_TIER };
  },
}
</script>
