import Creatures from '/imports/api/creature/creatures/Creatures';
import {
  assertEditPermission as editPermission,
  assertEditPermissionAsync as editPermissionAsync,
  assertViewPermission as viewPermission,
  assertOwnership as ownership
} from '/imports/api/sharing/sharingPermissions';

function getCreature(creature, fields) {
  if (typeof creature === 'string') {
    return Creatures.findOne(creature, { fields });
  } else {
    return creature;
  }
}

export function assertOwnership(creature, userId) {
  creature = getCreature(creature, { owner: 1 });
  ownership(creature, userId);
}

export function assertEditPermission(creature, userId) {
  creature = getCreature(creature, { owner: 1, writers: 1 });
  editPermission(creature, userId);
}

export function assertViewPermission(creature, userId) {
  creature = getCreature(creature, { owner: 1, readers: 1, writers: 1, public: 1 });
  viewPermission(creature, userId);
}

// RA: async twins for server code moving off Fibers (Meteor 3 prep)
async function getCreatureAsync(creature, fields) {
  if (typeof creature === 'string') {
    return Creatures.findOneAsync(creature, { fields });
  } else {
    return creature;
  }
}

export async function assertOwnershipAsync(creature, userId) {
  creature = await getCreatureAsync(creature, { owner: 1 });
  ownership(creature, userId);
}

export async function assertEditPermissionAsync(creature, userId) {
  creature = await getCreatureAsync(creature, { owner: 1, writers: 1 });
  await editPermissionAsync(creature, userId);
}
