import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';

const removeEmail = new ValidatedMethod({
  name: 'users.removeEmail',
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
      'You must be logged in to remove an email address');
    if (!user.emails) {
      throw new Meteor.Error('No email to remove',
        'No email addresses are associated with this account');
    }
    if (user.emails.length == 1) {
      throw new Meteor.Error('Can\'t remove last email',
        'You may not remove the last email address from your account');
    }
    // RA: await works on Meteor 2.16 (sync) and 3 (async) Accounts functions
    await Accounts.removeEmail(userId, email);
  }
});

export default removeEmail;
