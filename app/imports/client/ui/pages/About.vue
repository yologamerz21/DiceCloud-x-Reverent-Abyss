<template lang="html">
  <div>
    <!-- RA: lead with TAC and Reverent Abyss; DiceCloud's history stays below as its credit -->
    <section class="layout column align-center ma-2 mt-8">
      <div style="max-width: 800px;">
        <h2 class="text-h4 mb-1">
          The Abyssal Codex
        </h2>
        <!-- RA: the version this server is running -->
        <div class="text-body-2 text--secondary mb-4">
          <app-version prefix="Version " />
        </div>
        <p>
          The Abyssal Codex (TAC) is the web app for
          <a
            href="https://ulier-giles.itch.io/reverent-abyss"
            target="_blank"
            rel="noopener"
          >Reverent Abyss</a>, a tabletop RPG by Ulier Giles. It keeps your
          characters in sync with the Reverent Abyss rules, and lets you build and
          share libraries of content for your table.
        </p>
        <p>
          TAC is a fork of DiceCloud and, like DiceCloud, is free software under the
          GPL. Its source is on
          <a
            href="https://github.com/yologamerz21/DiceCloud-x-Reverent-Abyss"
            target="_blank"
            rel="noopener"
          >GitHub</a>.
        </p>
      </div>
    </section>
    <section class="layout column align-center ma-2 mt-4">
      <div style="max-width: 800px;">
        <h3 class="text-h5 mb-2">
          Built on DiceCloud
        </h3>
        <p>
          <a
            href="https://github.com/ThaumRystra/DiceCloud"
            target="_blank"
            rel="noopener"
          >DiceCloud</a> is a single-developer project started in 2014 with the aim of
          being a character sheet that stayed in sync between the DM and their
          players, and made it clear where every value in the sheet came from, and
          how it was calculated.
        </p>
        <h3 class="text-h6 mb-2">
          DiceCloud's special thanks
        </h3>
        <p>
          <b>Sam;</b> without her love, DiceCloud could not hope to exist
        </p><p>
          <b>The "Heroes" of Asaea</b> The D&amp;D party whose joy was the fuel
          powering the early versions of DiceCloud.
        </p>
        <h3 class="text-h6">
          DiceCloud's Paragon tier Patrons
        </h3>
        <v-list
          avatar
          two-line
          style="background: inherit;"
        >
          <v-list-item
            v-for="paragon in paragons"
            :key="paragon.name"
          >
            <v-list-item-avatar>
              <v-img :src="`/images/paragons/${paragon.avatar}.png`" />
            </v-list-item-avatar>
            <v-list-item-content>
              <v-list-item-title>
                {{ paragon.name }}
              </v-list-item-title>
              <v-list-item-subtitle>
                {{ paragon.title }}
              </v-list-item-subtitle>
            </v-list-item-content>
          </v-list-item>
        </v-list>
      </div>
    </section>
  </div>
</template>

<script lang="js">
import AppVersion from '/imports/client/ui/components/AppVersion.vue';

export default {
  components: {
    AppVersion,
  },
  data(){ return {
    paragons:[{
      name: 'Kira Ametrine',
      title: 'Cleric of Lewd',
      avatar: 'kira'
    },{
      name: 'Satherian',
      title: 'Defender of Naptime',
      avatar: 'satherian'
    },{
      name: 'Vinton',
      title: 'The Gravekeeper',
      avatar: 'vinton'
    },{
      name: 'Lord of Junk',
      title: 'Archwizard of the Odd',
      avatar: 'lordOfJunk'
    },{
      name: 'Dai',
      title: 'A Kobold\'s Best Friend',
      avatar: 'dai'
    }, {
      name: 'Vibes',
      title: 'Kell of Nothing',
      avatar: 'vibes'
    }, {
      name: 'ßlue',
      title: 'Embodiment of Greed',
      avatar: 'blue'
    },
    ],
  }},
}
</script>

<style lang="css" scoped>
</style>
