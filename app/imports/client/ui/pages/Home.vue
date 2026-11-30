<template>
  <!-- RA: The Abyssal Codex landing page; replaces DiceCloud's 5e and Patreon pitch -->
  <div
    class="home content layout column justify-space-between"
    style="min-height: 100%;"
  >
    <section class="py-12 px-4">
      <v-row
        align="end"
        justify="center"
        class="mb-8"
      >
        <v-col
          class="text-center"
          cols="12"
        >
          <v-img
            src="/tac-icon.svg"
            width="120"
            height="120"
            class="mx-auto mb-6"
            contain
          />
          <h1 class="text-h3 mb-4">
            The Abyssal Codex
          </h1>
          <h4 class="text-h6 font-weight-regular">
            The companion web app for Reverent Abyss
          </h4>
        </v-col>
      </v-row>
      <v-layout
        v-if="!signedIn"
        align-center
        justify-center
      >
        <v-btn
          color="accent"
          rounded
          large
          to="/register"
          class="mr-4"
        >
          Register
        </v-btn>
        <v-btn
          color="accent"
          rounded
          outlined
          large
          to="/sign-in"
        >
          Sign In
        </v-btn>
      </v-layout>
      <v-layout
        v-else
        align-center
        justify-center
      >
        <v-btn
          color="accent"
          rounded
          large
          to="/character-list"
        >
          My Characters
        </v-btn>
      </v-layout>
    </section>
    <section class="text-center py-8 px-4">
      <v-layout
        wrap
        justify-space-around
        class="selling-points"
      >
        <v-layout
          v-for="point in sellingPoints"
          :key="point.title"
          column
          align-center
          class="px-4"
        >
          <v-icon
            x-large
            color="primary"
            class="ma-2"
          >
            {{ point.icon }}
          </v-icon>
          <h3 class="mb-2">
            {{ point.title }}
          </h3>
          <p>
            {{ point.text }}
          </p>
        </v-layout>
      </v-layout>
    </section>
    <section class="text-center pa-5">
      <v-divider class="mb-5" />
      <v-layout
        wrap
        align-center
        justify-center
      >
        <v-btn
          v-for="link in links"
          :key="link.name"
          :href="link.href"
          target="_blank"
          rel="noopener"
          text
          class="ma-1"
        >
          {{ link.name }}
          <v-icon
            right
            small
          >
            mdi-open-in-new
          </v-icon>
        </v-btn>
      </v-layout>
    </section>
  </div>
</template>

<script lang="js">
export default {
  data() {return {
    sellingPoints: [{
      icon: 'mdi-sword-cross',
      title: 'Built for Reverent Abyss',
      text: '2d10 rolls, the RA stat table and Mortality are built in, ready for the Character Base and Armoury libraries.',
    }, {
      icon: 'mdi-bookshelf',
      title: 'Share your homebrew',
      text: 'Build libraries of classes, gear and features and share them with your table.',
    }, {
      icon: 'mdi-file-tree-outline',
      title: 'Live character sheets',
      text: 'Sheets recompute in real time from equipment, features and buffs.',
    }],
    links: [
      { name: 'Reverent Abyss on itch.io', href: 'https://ulier-giles.itch.io/reverent-abyss' },
      { name: 'GitHub', href: 'https://github.com/yologamerz21/DiceCloud-x-Reverent-Abyss' },
      { name: 'Built on DiceCloud', href: 'https://github.com/ThaumRystra/DiceCloud' },
    ],
  }},
  meteor: {
    signedIn() {
      return Meteor.userId();
    },
  }
};
</script>

<style scoped>
.selling-points>* {
  max-width: 400px;
}
</style>
