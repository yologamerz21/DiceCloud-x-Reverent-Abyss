import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import ArchiveCreatureFiles from '/imports/api/creature/archive/ArchiveCreatureFiles';
import UserImages from '/imports/api/files/userImages/UserImages';
const fileCollections = [ArchiveCreatureFiles, UserImages];

const updateFileStorageUsed = new ValidatedMethod({
  name: 'users.recalculateFileStorageUsed',
  validate: null,
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 5,
    timeInterval: 5000,
  },
  async run() {
    const userId = this.userId;
    if (!userId) throw new Meteor.Error('No user',
      'You must be logged in to recalculate your file use');
    // RA: server only. On Meteor 2.16 a browser simulation would end at the first await
    if (this.isSimulation) return;
    const user = await Meteor.users.findOneAsync(userId);
    if (!user) {
      throw new Meteor.Error('noUser', 'User not found');
    }
    await updateFileStorageUsedWorkAsync(userId);
  }
});

export default updateFileStorageUsed;

// RA: async (Meteor 3 prep); the sync versions are gone. ostrio:files keeps its docs in a plain
// Mongo collection (`.collection`), so they can be read with the async API.
export async function updateFileStorageUsedWorkAsync(userId) {
  if (!userId) {
    throw new Meteor.Error('idRequired',
      'No user ID was provided to update file storage used')
  }

  let sum = 0;
  for (const files of fileCollections) {
    await files.collection.find({ userId }, { fields: { size: 1 } }).forEachAsync(file => {
      sum += file.size;
    });
  }

  await Meteor.users.updateAsync(userId, {
    $set: {
      fileStorageUsed: sum,
    }
  });
}

export async function incrementFileStorageUsedAsync(userId, amount) {
  if (!userId) {
    throw new Meteor.Error('idRequired',
      'No user ID was provided to update file storage used')
  }

  const user = await Meteor.users.findOneAsync(userId, { fields: { fileStorageUsed: 1 } });
  if (!user) {
    throw new Meteor.Error('noUser', 'User not found');
  }

  if (user.fileStorageUsed === undefined) {
    // The user doesn't have a current value for storage used, calculate it
    // from scratch
    await updateFileStorageUsedWorkAsync(userId);
  } else {
    await Meteor.users.updateAsync(userId, {
      $inc: {
        fileStorageUsed: amount,
      }
    });
  }
}
