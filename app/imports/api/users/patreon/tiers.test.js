import { assert } from 'chai';
import { Random } from 'meteor/random';
import { getTierByEntitledCents, getUserTier, TAC_TIER } from '/imports/api/users/patreon/tiers';
import Creatures from '/imports/api/creature/creatures/Creatures';
import assertHasCharacterSlots, {
  characterSlotsRemaining,
} from '/imports/api/creature/creatures/methods/assertHasCharacterSlots';

// RA: The Abyssal Codex gives every user the same single tier
describe('TAC account tier', function () {
  it('TAC_TIER has the agreed limits', function () {
    assert.deepEqual({ ...TAC_TIER }, {
      name: 'Codex Bearer',
      invites: 0,
      characterSlots: 10,
      tabletopSlots: 0,
      fileStorage: 500,
      paidBenefits: true,
    });
  });

  it('resolves every entitlement to TAC_TIER', function () {
    [undefined, 0, 500, 5000].forEach(cents => {
      assert.strictEqual(getTierByEntitledCents(cents), TAC_TIER, `${cents} cents`);
    });
  });

  if (!Meteor.isServer) return;

  const userIds = [];
  const insertUser = (doc = {}) => {
    const id = Meteor.users.insert({ createdAt: new Date(), username: `tier-test-${Random.id()}`, ...doc });
    userIds.push(id);
    return id;
  };

  after(function () {
    Creatures.remove({ owner: { $in: userIds } });
    Meteor.users.remove({ _id: { $in: userIds } });
  });

  it('ignores patreon entitlement', function () {
    const userId = insertUser({
      services: { patreon: { id: Random.id(), entitledCents: 5000 } },
    });
    assert.strictEqual(getUserTier(userId), TAC_TIER);
  });

  it('ignores disablePatreon', function () {
    const userId = insertUser();
    Meteor.settings.public = Meteor.settings.public || {};
    const before = Meteor.settings.public.disablePatreon;
    Meteor.settings.public.disablePatreon = true;
    try {
      assert.strictEqual(getUserTier(userId), TAC_TIER);
    } finally {
      Meteor.settings.public.disablePatreon = before;
    }
  });

  it('over-limit user keeps characters but has no slots', function () {
    const userId = insertUser();
    for (let i = 0; i < 12; i++) {
      Creatures.insert({ name: `Over limit ${i}`, owner: userId, dirty: true });
    }
    assert.strictEqual(characterSlotsRemaining(userId), -2);
    assert.throws(() => assertHasCharacterSlots(userId));
    assert.strictEqual(Creatures.find({ owner: userId }).count(), 12);
  });
});
