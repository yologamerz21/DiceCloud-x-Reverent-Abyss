import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { Accounts } from 'meteor/accounts-base';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import Libraries, { removeLibaryWorkAsync } from '/imports/api/library/Libraries';
import Creatures from '/imports/api/creature/creatures/Creatures';
import { removeCreatureWorkAsync } from '/imports/api/creature/creatures/methods/removeCreature';

Meteor.users.deleteMyAccount = new ValidatedMethod({
  name: 'users.deleteMyAccount',
  validate: null,
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 1,
    timeInterval: 5000,
  },
  async run() {
    // RA: this.userId, not Meteor.userId(), so it doesn't depend on the method context surviving
    // an await
    const userId = this.userId;
    if (!userId) throw new Meteor.Error('No user',
      'You must be logged in to delete your account');

    // RA: server only; on Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;

    // Delete all creatures
    const creatures = await Creatures.find({ owner: userId }, { fields: { _id: 1 } }).fetchAsync();
    for (const creature of creatures) {
      await removeCreatureWorkAsync(creature._id);
    }

    // Remove permissions from all creatures
    await Creatures.updateAsync({
      $or: [
        { writers: userId },
        { readers: userId },
      ],
    }, {
      $pull: {
        writers: userId,
        readers: userId
      },
    }, {
      multi: true,
    });

    // Delete all libraries
    const libraries = await Libraries.find({ owner: userId }, { fields: { _id: 1 } }).fetchAsync();
    for (const library of libraries) {
      await removeLibaryWorkAsync(library._id);
    }

    // Remove permissions from all libraries
    await Libraries.updateAsync({
      $or: [
        { writers: userId },
        { readers: userId },
      ],
    }, {
      $pull: {
        writers: userId,
        readers: userId
      },
    }, {
      multi: true,
    });

    // RA: sign this connection out first, as Meteor's own logout does.
    // Removing the user removes the login token this connection uses, which
    // closed it before the result was sent; the client reconnected, signed
    // out, sent the call again and was told "No user"
    if (Meteor.isServer && this.connection) {
      Accounts._setLoginToken(userId, this.connection, null);
      this.setUserId(null);
    }

    // delete the account
    await Meteor.users.removeAsync(userId);
  }
});
