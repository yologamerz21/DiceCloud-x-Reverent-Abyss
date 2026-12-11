import LibraryCollections from '/imports/api/library/LibraryCollections';
import Libraries from '/imports/api/library/Libraries';
import { union } from 'lodash';

export default function getUserLibraryIds(userId) {
  if (!userId) return [];
  const user = Meteor.users.findOne(userId);
  let subbedIds = user?.subscribedLibraries || [];
  const subCollections = user?.subscribedLibraryCollections || [];
  LibraryCollections.find({
    $or: [
      { owner: userId },
      { writers: userId },
      { readers: userId },
      { _id: { $in: subCollections }, public: true },
    ]
  }, { fields: { libraries: 1 } }).forEach(collection => {
    subbedIds = union(subbedIds, collection.libraries);
  });
  const libraryIds = Libraries.find({
    $or: [
      { owner: userId },
      { writers: userId },
      { readers: userId },
      { _id: { $in: subbedIds }, public: true },
    ]
  }, {
    fields: { _id: 1 }
  }).map(lib => lib._id);
  return libraryIds;
}

// RA: async twin for server code moving off Fibers (Meteor 3 prep). Same steps; keep in step.
export async function getUserLibraryIdsAsync(userId) {
  if (!userId) return [];
  const user = await Meteor.users.findOneAsync(userId);
  let subbedIds = user?.subscribedLibraries || [];
  const subCollections = user?.subscribedLibraryCollections || [];
  const collections = await LibraryCollections.find({
    $or: [
      { owner: userId },
      { writers: userId },
      { readers: userId },
      { _id: { $in: subCollections }, public: true },
    ]
  }, { fields: { libraries: 1 } }).fetchAsync();
  collections.forEach(collection => {
    subbedIds = union(subbedIds, collection.libraries);
  });
  const libraries = await Libraries.find({
    $or: [
      { owner: userId },
      { writers: userId },
      { readers: userId },
      { _id: { $in: subbedIds }, public: true },
    ]
  }, {
    fields: { _id: 1 }
  }).fetchAsync();
  return libraries.map(lib => lib._id);
}
