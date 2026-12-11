import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import Creatures from '/imports/api/creature/creatures/Creatures';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';

const updateCreature = new ValidatedMethod({
  name: 'creatures.update',
  validate({ _id, path }) {
    if (!_id) return false;
    // Allowed fields
    let allowedFields = [
      'name',
      'alignment',
      'gender',
      'picture',
      'avatarPicture',
      'color',
      'settings',
    ];
    if (!allowedFields.includes(path[0])) {
      throw new Meteor.Error('Creatures.methods.update.denied',
        'This field can\'t be updated using this method');
    }
  },
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ _id, path, value }) {
    const modifier = (value === undefined || value === null)
      ? { $unset: { [path.join('.')]: 1 } }
      : { $set: { [path.join('.')]: value } };
    // RA: the browser's copy writes before any await; on Meteor 2.16 its simulation ends at the
    // first await. The server does the checks and the real write below.
    if (this.isSimulation) {
      Creatures.update(_id, modifier);
      return;
    }
    const creature = await Creatures.findOneAsync(_id);
    await assertEditPermissionAsync(creature, this.userId);
    await Creatures.updateAsync(_id, modifier);
  },
});

export default updateCreature;
