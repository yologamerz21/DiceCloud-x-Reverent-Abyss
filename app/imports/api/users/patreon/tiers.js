// RA: The Abyssal Codex has no paid tiers. Every user gets TAC_TIER, whatever
// their Patreon state or the old disablePatreon setting says. Keep TIERS a
// table so an application-granted tier can be added later as another row.
const TAC_TIER = Object.freeze({
  name: 'Codex Bearer',
  invites: 0,
  characterSlots: 10,
  tabletopSlots: 0,
  fileStorage: 500, // MB
  paidBenefits: true,
});

const TIERS = Object.freeze([TAC_TIER]);

// eslint-disable-next-line no-unused-vars
export function getTierByEntitledCents(entitledCents = 0) {
  return TAC_TIER;
}

export function getUserTier(user) {
  if (!user) throw 'user must be provided';
  if (typeof user === 'string') {
    user = Meteor.users.findOne(user, { fields: { _id: 1 } });
    if (!user) throw 'User not found';
  }
  return TAC_TIER;
}

// RA: async twin for server code moving off Fibers (Meteor 3 prep)
export async function getUserTierAsync(user) {
  if (!user) throw 'user must be provided';
  if (typeof user === 'string') {
    user = await Meteor.users.findOneAsync(user, { fields: { _id: 1 } });
    if (!user) throw 'User not found';
  }
  return TAC_TIER;
}

export function assertUserHasPaidBenefits(user) {
  let tier = getUserTier(user);
  if (!tier.paidBenefits) {
    throw new Meteor.Error('no paid benefits',
      `The ${tier.name} tier does not have the required benefits`);
  }
}

// RA: async twin (Meteor 3 prep)
export async function assertUserHasPaidBenefitsAsync(user) {
  const tier = await getUserTierAsync(user);
  if (!tier.paidBenefits) {
    throw new Meteor.Error('no paid benefits',
      `The ${tier.name} tier does not have the required benefits`);
  }
}

export default TIERS;
export { TAC_TIER };
