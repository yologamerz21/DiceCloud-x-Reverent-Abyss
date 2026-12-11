import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import Tabletops from '../Tabletops';
import { assertUserHasPaidBenefitsAsync } from '/imports/api/users/patreon/tiers';
import { assertCanEditTabletopAsync, assertUserIsTabletopOwnerAsync } from './shared/tabletopPermissions';

const updateTabletopSharing = new ValidatedMethod({

  name: 'tabletops.updateSharing',

  validate({ tabletopId, userId, role }) {
    // RA: returning false doesn't stop a ValidatedMethod, so throw
    if (!userId) throw new Meteor.Error('tabletops.updateSharing.denied', 'No user given');
    if (!tabletopId) throw new Meteor.Error('tabletops.updateSharing.denied', 'No tabletop given');
    // Allowed fields
    const roles = [
      'owner',
      'gameMaster',
      'player',
      'spectator',
      'none',
    ];
    if (!roles.includes(role)) {
      throw new Meteor.Error('tabletops.updateSharing.denied',
        'Invalid role selected');
    }
  },

  mixins: [RateLimiterMixin],
  // @ts-expect-error Rate limit not defined
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },

  async run({ tabletopId, userId, role }) {
    if (!this.userId) {
      throw new Meteor.Error('tabletops.update.denied',
        'You need to be logged in to update a tabletop');
    }
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    const tabletop = await Tabletops.findOneAsync(tabletopId);
    await assertUserHasPaidBenefitsAsync(this.userId);
    await assertCanEditTabletopAsync(tabletop, this.userId);

    if (role === 'owner') {
      await assertUserIsTabletopOwnerAsync(tabletop, this.userId);
    }

    // Check that the new user exists
    const userToAdd = await Meteor.users.findOneAsync({ _id: userId }, { fields: { _id: 1 } });
    if (!userToAdd) {
      throw new Meteor.Error('User not found',
        'The user could not be found'
      );
    }

    let update;
    switch (role) {
      case 'owner':
        update = {
          $set: { owner: userId },
          $addToSet: {
            gameMasters: this.userId,
          },
          $pull: {
            players: this.userId,
            spectators: this.userId,
          },
        };
        break;
      case 'gameMaster':
        update = {
          $addToSet: {
            gameMasters: userId,
          },
          $pull: {
            players: userId,
            spectators: userId,
          },
        };
        break;
      case 'player':
        update = {
          $addToSet: {
            players: userId,
          },
          $pull: {
            gameMasters: userId,
            spectators: userId,
          },
        };
        break;
      case 'spectator':
        update = {
          $addToSet: {
            spectators: userId,
          },
          $pull: {
            gameMasters: userId,
            players: userId,
          },
        };
        break;
      case 'none':
        update = {
          $pull: {
            gameMasters: userId,
            players: userId,
            spectators: userId,
          },
        };
        break;
    }
    if (!update) return;
    return Tabletops.updateAsync(tabletopId, update)
  },

});

export default updateTabletopSharing;
