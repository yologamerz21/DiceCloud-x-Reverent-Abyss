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
    // RA: the browser's copy of this method writes straight away, before any await. On Meteor
    // 2.16 the simulation ends at the first await, so a write after it would be sent to the
    // server as a plain collection write and refused. The server does the checks and the real
    // write below.
    if (this.isSimulation) {
      const property = CreatureProperties.findOne(_id, { fields: { type: 1 } });
      if (!property) return;
      CreatureProperties.update(_id, {
        $pull: { [path.join('.')]: { _id: itemId } },
        $set: { dirty: true }
      }, { selector: { type: property.type }, getAutoValues: false });
      return;
    }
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
