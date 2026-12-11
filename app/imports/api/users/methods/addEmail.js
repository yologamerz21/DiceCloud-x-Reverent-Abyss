import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';

const addEmail = new ValidatedMethod({
  name: 'users.addEmail',
  validate: new SimpleSchema({
    email: {
      type: String,
      regEx: SimpleSchema.RegEx.Email,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 1,
    timeInterval: 5000,
  },
  async run({ email }) {
    const userId = this.userId;
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    const user = userId && await Meteor.users.findOneAsync(userId);
    if (!user) throw new Meteor.Error('No user',
      'You must be logged in to add an email address');
    if (user.emails && user.emails.length >= 2) {
      throw new Meteor.Error('Emails full',
        'You may only have up to 2 email addresses per account');
    }
    // RA: await works on Meteor 2.16 (sync) and 3 (async) Accounts functions
    await Accounts.addEmail(userId, email);
    await Accounts.sendVerificationEmail(userId, email);
  }
});

export default addEmail;
