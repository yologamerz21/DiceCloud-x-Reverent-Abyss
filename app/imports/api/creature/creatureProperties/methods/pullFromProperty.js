import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { checkId, checkPath } from '/imports/api/utility/methodArguments';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import { getRootCreatureAncestorAsync } from '/imports/api/creature/creatureProperties/getRootCreatureAncestor';

const pullFromProperty = new ValidatedMethod({
  name: 'creatureProperties.pull',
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
  async run({ _id, path, itemId }) {
    // Permissions
    let property = await CreatureProperties.findOneAsync(_id);
    let rootCreature = await getRootCreatureAncestorAsync(property);
    await assertEditPermissionAsync(rootCreature, this.userId);

    // Do work
    await CreatureProperties.updateAsync(property._id, {
      $pull: { [path.join('.')]: { _id: itemId } },
      $set: { dirty: true }
    }, {
      selector: { type: property.type },
      getAutoValues: false,
    });
  }
});

export default pullFromProperty;
