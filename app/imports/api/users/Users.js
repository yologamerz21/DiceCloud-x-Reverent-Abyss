import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import Libraries from '/imports/api/library/Libraries';
import LibraryCollections from '/imports/api/library/LibraryCollections';
import '/imports/api/users/methods/deleteMyAccount';
import '/imports/api/users/methods/addEmail';
import '/imports/api/users/methods/removeEmail';
import '/imports/api/users/methods/updateFileStorageUsed';
import { some } from 'lodash';
const defaultLibraries = process.env.DEFAULT_LIBRARIES && process.env.DEFAULT_LIBRARIES.split(',') || [];
const defaultLibraryCollections = process.env.DEFAULT_LIBRARY_COLLECTIONS && process.env.DEFAULT_LIBRARY_COLLECTIONS.split(',') || [];

const userSchema = new SimpleSchema({
  username: {
    type: String,
    optional: true,
    max: 30,
    min: 4,
  },
  emails: {
    type: Array,
    optional: true,
  },
  'emails.$': {
    type: Object,
  },
  'emails.$.address': {
    type: String,
    regEx: SimpleSchema.RegEx.Email,
  },
  'emails.$.verified': {
    type: Boolean,
  },
  registered_emails: {
    type: Array,
    optional: true,
  },
  'registered_emails.$': {
    type: Object,
    blackbox: true,
  },
  createdAt: {
    type: Date
  },
  services: {
    type: Object,
    optional: true,
    blackbox: true,
  },
  roles: {
    type: Array,
    optional: true,
  },
  'roles.$': {
    type: String
  },
  // In order to avoid an 'Exception in setInterval callback' from Meteor
  heartbeat: {
    type: Date,
    optional: true,
  },
  apiKey: {
    type: String,
    index: 1,
    optional: true,
  },
  darkMode: {
    type: Boolean,
    optional: true,
  },
  subscribedLibraries: {
    type: Array,
    defaultValue: defaultLibraries,
    maxCount: 100,
  },
  'subscribedLibraries.$': {
    type: String,
    max: 32,
  },
  subscribedLibraryCollections: {
    type: Array,
    defaultValue: defaultLibraryCollections,
    maxCount: 100,
  },
  'subscribedLibraryCollections.$': {
    type: String,
    max: 32,
  },
  subscribedCharacters: {
    type: Array,
    defaultValue: [],
    max: 100,
  },
  'subscribedCharacters.$': {
    type: String,
    max: 32,
  },
  fileStorageUsed: {
    type: Number,
    optional: true,
  },
  profile: {
    type: Object,
    blackbox: true,
    optional: true,
  },
  preferences: {
    type: Object,
    optional: true,
    defaultValue: {},
  },
  'preferences.swapAbilityScoresAndModifiers': {
    type: Boolean,
    optional: true,
  },
  'preferences.hidePropertySelectDialogHelp': {
    type: Boolean,
    optional: true,
  },
});

Meteor.users.attachSchema(userSchema);

Meteor.users.generateApiKey = new ValidatedMethod({
  name: 'users.generateApiKey',
  validate: null,
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run() {
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    if (!this.userId) return;
    const user = await Meteor.users.findOneAsync(this.userId, { fields: { apiKey: 1 } });
    if (!user) return;
    if (user.apiKey) return;
    const apiKey = Random.id(30);
    await Meteor.users.updateAsync(this.userId, { $set: { apiKey } });
  },
});

Meteor.users.setDarkMode = new ValidatedMethod({
  name: 'users.setDarkMode',
  validate: new SimpleSchema({
    darkMode: { type: Boolean, optional: true },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 2000,
  },
  async run({ darkMode }) {
    if (!this.userId) return;
    // RA: write in the browser first; on Meteor 2.16 a simulation ends at the first await
    if (this.isSimulation) {
      Meteor.users.update(this.userId, { $set: { darkMode } });
      return;
    }
    await Meteor.users.updateAsync(this.userId, { $set: { darkMode } });
  },
});

Meteor.users.sendVerificationEmail = new ValidatedMethod({
  name: 'users.sendVerificationEmail',
  validate: new SimpleSchema({
    userId: {
      type: String,
      optional: true,
    },
    address: {
      type: String,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ userId, address }) {
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    userId = this.userId || userId;
    const user = await Meteor.users.findOneAsync(userId, { fields: { emails: 1 } });
    if (!user) {
      throw new Meteor.Error('User not found',
        'Can\'t send a validation email to a user that does not exist');
    }
    if (!some(user.emails, email => email.address === address)) {
      throw new Meteor.Error('Email address not found',
        'The specified email address wasn\'t found on this user account');
    }
    // RA: await works on Meteor 2.16 (sync) and 3 (async) Accounts functions
    await Accounts.sendVerificationEmail(userId, address);
  }
});

Meteor.users.canPickUsername = new ValidatedMethod({
  name: 'users.canPickUsername',
  validate: userSchema.pick('username').validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ username }) {
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    const user = await Accounts.findUserByUsername(username);
    // You can pick your own username
    if (user && user._id === this.userId) {
      return false;
    }
    return !!user;
  }
});

Meteor.users.setUsername = new ValidatedMethod({
  name: 'users.setUsername',
  validate: userSchema.pick('username').validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ username }) {
    if (!this.userId) throw 'Can only set your username if logged in';
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    return Accounts.setUsername(this.userId, username)
  }
});

Meteor.users.setPreference = new ValidatedMethod({
  name: 'users.setPreference',
  validate: new SimpleSchema({
    preference: {
      type: String,
    },
    value: {
      type: SimpleSchema.oneOf(Boolean),
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ preference, value }) {
    if (!this.userId) throw 'You can only set preferences once logged in';
    const prefPath = `preferences.${preference}`
    const modifier = value == true
      ? { $set: { [prefPath]: true } }
      : { $unset: { [prefPath]: 1 } };
    // RA: write in the browser first; on Meteor 2.16 a simulation ends at the first await
    if (this.isSimulation) return Meteor.users.update(this.userId, modifier);
    return Meteor.users.updateAsync(this.userId, modifier);
  },
});

if (Meteor.isServer) {
  Accounts.onCreateUser((options, user) => {
    // RA: counts are bumped in the background so creating the user doesn't wait on them
    if (defaultLibraries?.length) {
      Libraries.updateAsync({
        _id: { $in: defaultLibraries }
      }, {
        $inc: { subscriberCount: 1 }
      }, {
        multi: true,
      }).catch(error => console.error('Failed to count library subscribers', error));
    }
    if (defaultLibraryCollections?.length) {
      LibraryCollections.updateAsync({
        _id: { $in: defaultLibraryCollections }
      }, {
        $inc: { subscriberCount: 1 }
      }, {
        multi: true,
      }).catch(error => console.error('Failed to count library collection subscribers', error));
    }
    return user;
  });
}

Meteor.users.subscribeToLibrary = new ValidatedMethod({
  name: 'users.subscribeToLibrary',
  validate: new SimpleSchema({
    libraryId: {
      type: String,
      max: 32,
    },
    subscribe: {
      type: Boolean,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 2000,
  },
  async run({ libraryId, subscribe }) {
    if (!this.userId) throw 'Can only subscribe if logged in';
    // RA: `$pull` for a single id. Upstream passed a string to `$pullAll`, which expects an array
    // and only worked if the schema clean wrapped it
    const modifier = subscribe
      ? { $addToSet: { subscribedLibraries: libraryId } }
      : { $pull: { subscribedLibraries: libraryId } };
    // RA: write in the browser first; on Meteor 2.16 a simulation ends at the first await
    if (this.isSimulation) return Meteor.users.update(this.userId, modifier);
    await Libraries.updateAsync({ _id: libraryId }, { $inc: { subscriberCount: subscribe ? 1 : -1 } });
    return Meteor.users.updateAsync(this.userId, modifier);
  }
});

Meteor.users.subscribeToLibraryCollection = new ValidatedMethod({
  name: 'users.subscribeToLibraryCollection',
  validate: new SimpleSchema({
    libraryCollectionId: {
      type: String,
      max: 32,
    },
    subscribe: {
      type: Boolean,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ libraryCollectionId, subscribe }) {
    if (!this.userId) throw 'Can only subscribe if logged in';
    // RA: `$pull`, not `$pullAll` with a string (see subscribeToLibrary)
    const modifier = subscribe
      ? { $addToSet: { subscribedLibraryCollections: libraryCollectionId } }
      : { $pull: { subscribedLibraryCollections: libraryCollectionId } };
    // RA: write in the browser first; on Meteor 2.16 a simulation ends at the first await
    if (this.isSimulation) return Meteor.users.update(this.userId, modifier);
    await LibraryCollections.updateAsync({ _id: libraryCollectionId }, { $inc: { subscriberCount: subscribe ? 1 : -1 } });
    return Meteor.users.updateAsync(this.userId, modifier);
  }
});

Meteor.users.findUserByUsernameOrEmail = new ValidatedMethod({
  name: 'users.findUserByUsernameOrEmail',
  validate: new SimpleSchema({
    usernameOrEmail: {
      type: String,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ usernameOrEmail }) {
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    const user = await Accounts.findUserByUsername(usernameOrEmail) ||
      await Accounts.findUserByEmail(usernameOrEmail);
    return user && user._id;
  }
});
