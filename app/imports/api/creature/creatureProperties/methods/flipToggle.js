import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { assertEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import { getRootCreatureAncestorAsync } from '/imports/api/creature/creatureProperties/getRootCreatureAncestor';

const flipToggle = new ValidatedMethod({
  name: 'creatureProperties.flipToggle',
  validate({ _id }) {
    if (!_id) throw new Meteor.Error('No _id', '_id is required');
  },
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run({ _id }) {
    // RA: the browser's copy of this method writes straight away, before any await. On Meteor
    // 2.16 the simulation ends at the first await, so a write after it would be sent to the
    // server as a plain collection write and refused. The server does the checks and the real
    // write below.
    if (this.isSimulation) {
      const property = CreatureProperties.findOne(_id, { fields: { type: 1, enabled: 1, disabled: 1 } });
      if (property?.type !== 'toggle' || (!property.enabled && !property.disabled)) return;
      const currentValue = !property.disabled;
      CreatureProperties.update(_id, {
        $set: { enabled: !currentValue, disabled: currentValue, dirty: true }
      }, { selector: { type: 'toggle' } });
      return;
    }
    // Permission
    let property = await CreatureProperties.findOneAsync(_id, {
      fields: { type: 1, root: 1, enabled: 1, disabled: 1 }
    });
    if (property.type !== 'toggle') {
      throw new Meteor.Error('wrong property',
        'This method can only be applied to toggles');
    }
    if (!property.enabled && !property.disabled) {
      throw new Meteor.Error('Computed toggle',
        'Can\'t flip a toggle that is computed')
    }
    let rootCreature = await getRootCreatureAncestorAsync(property);
    await assertEditPermissionAsync(rootCreature, this.userId);

    // Invert the current value, disabled is the canonical store of value
    const currentValue = !property.disabled;
    await CreatureProperties.updateAsync(_id, {
      $set: {
        enabled: !currentValue,
        disabled: currentValue,
        dirty: true,
      }
    }, {
      selector: { type: 'toggle' },
    });
  },
});

export default flipToggle;
