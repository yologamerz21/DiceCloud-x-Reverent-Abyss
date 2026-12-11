import LibraryCollections from '/imports/api/library/LibraryCollections';
import Creatures from '/imports/api/creature/creatures/Creatures';
import getUserLibraryIds, { getUserLibraryIdsAsync } from './getUserLibraryIds';
import { intersection, union } from 'lodash';

export default function getCreatureLibraryIds(creature, userId) {
  if (!userId) return [];

  // Get the ids of libraries the user is permitted to view
  const userLibIds = getUserLibraryIds(userId);

  // If given a creature Id, get the creature document
  if (typeof creature === 'string') {
    creature = Creatures.findOne(creature, {
      fields: {
        allowedLibraries: 1,
        allowedLibraryCollections: 1,
      }
    });
    if (!creature) return userLibIds;
  }

  // If the creature does not restrict the libraries, let it use them all
  if (!creature.allowedLibraryCollections && !creature.allowedLibraries) {
    return userLibIds;
  }

  // Get the ids of the libraries that the creature allows
  const allowedCollections = creature.allowedLibraryCollections || [];
  let creatureLibIds = creature.allowedLibraries || [];
  LibraryCollections.find({
    _id: { $in: allowedCollections }
  }, { fields: { libraries: 1 } }).forEach(collection => {
    creatureLibIds = union(creatureLibIds, collection.libraries);
  });

  // return all the ids that the creature allows and the user can view
  return intersection(userLibIds, creatureLibIds);
}

// RA: async twin for server code moving off Fibers (Meteor 3 prep). Same steps; keep in step.
export async function getCreatureLibraryIdsAsync(creature, userId) {
  if (!userId) return [];
  const userLibIds = await getUserLibraryIdsAsync(userId);
  if (typeof creature === 'string') {
    creature = await Creatures.findOneAsync(creature, {
      fields: {
        allowedLibraries: 1,
        allowedLibraryCollections: 1,
      }
    });
    if (!creature) return userLibIds;
  }
  if (!creature.allowedLibraryCollections && !creature.allowedLibraries) {
    return userLibIds;
  }
  const allowedCollections = creature.allowedLibraryCollections || [];
  let creatureLibIds = creature.allowedLibraries || [];
  const collections = await LibraryCollections.find({
    _id: { $in: allowedCollections }
  }, { fields: { libraries: 1 } }).fetchAsync();
  collections.forEach(collection => {
    creatureLibIds = union(creatureLibIds, collection.libraries);
  });
  return intersection(userLibIds, creatureLibIds);
}
