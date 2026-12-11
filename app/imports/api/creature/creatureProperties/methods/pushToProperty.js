import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { checkId, checkPath } from '/imports/api/utility/methodArguments';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import { getRootCreatureAncestorAsync } from '/imports/api/creature/creatureProperties/getRootCreatureAncestor';
import { get } from 'lodash';

const pushToProperty = new ValidatedMethod({
  name: 'creatureProperties.push',
  // RA: an _id and a path the client can't turn into selectors or operators
  validate({ _id, path }) {
    checkId(_id);
    checkPath(path);
  },
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ _id, path, value }) {
    // Permissions
    let property = await CreatureProperties.findOneAsync(_id);
    let rootCreature = await getRootCreatureAncestorAsync(property);
    await assertEditPermissionAsync(rootCreature, this.userId);

    let joinedPath = path.join('.');

    // Respect maxCount
    let schema = CreatureProperties.simpleSchema(property);
    let maxCount = schema.get(joinedPath, 'maxCount');

    if (Number.isFinite(maxCount)) {
      let array = get(property, path);
      let currentCount = array ? array.length : 0;
      if (currentCount >= maxCount) {
        throw new Meteor.Error(
          'Array is full',
          `Cannot have more than ${maxCount} values`
        );
      }
    }

    // Do work
    await CreatureProperties.updateAsync(property._id, {
      $push: { [joinedPath]: value },
      $set: { dirty: true },
    }, {
      selector: { type: property.type },
    });
  }
});

export default pushToProperty;
