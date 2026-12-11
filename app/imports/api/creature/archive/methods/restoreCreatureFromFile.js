import SCHEMA_VERSION from '/imports/constants/SCHEMA_VERSION';
import SimpleSchema from 'simpl-schema';
import { ValidatedMethod } from 'meteor/mdg:validated-method';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import Creatures from '/imports/api/creature/creatures/Creatures';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import CreatureLogs from '/imports/api/creature/log/CreatureLogs';
import Experiences from '/imports/api/creature/experience/Experiences';
import { removeCreatureWorkAsync } from '/imports/api/creature/creatures/methods/removeCreature';
import ArchiveCreatureFiles from '/imports/api/creature/archive/ArchiveCreatureFiles';
import { assertHasCharactersSlotsAsync } from '/imports/api/creature/creatures/methods/assertHasCharacterSlots';
import { incrementFileStorageUsedAsync } from '/imports/api/users/methods/updateFileStorageUsed';
import verifyArchiveSafety from '/imports/api/creature/archive/methods/verifyArchiveSafety';
import { rebuildNestedSetsAsync } from '/imports/api/parenting/parentingFunctions';
import { insertManyAsync } from '/imports/api/utility/insertMany';

let migrateArchive;
if (Meteor.isServer) {
  migrateArchive = require('/imports/migrations/archive/migrateArchive').default;
}

async function restoreCreature(archive, userId) {
  if (SCHEMA_VERSION < archive.meta.schemaVersion) {
    throw new Meteor.Error('Incompatible',
      'The archive file is from a newer version. Update required to read.')
  }

  // Migrate and verify the archive meets the current schema
  migrateArchive(archive);

  // Asset that the archive is safe
  verifyArchiveSafety(archive);

  // Don't upload creatures twice
  const existingCreature = await Creatures.findOneAsync(archive.creature._id, {
    fields: { _id: 1 }
  });
  if (existingCreature) throw new Meteor.Error('Already exists',
    'The creature you are trying to restore already exists.')

  // Ensure the user owns the restored creature
  archive.creature.owner = userId;

  // Insert the creature sub documents
  // They still have their original _id's
  await Creatures.insertAsync(archive.creature);
  try {
    // Add all the properties
    if (archive.properties && archive.properties.length) {
      await insertManyAsync(CreatureProperties, archive.properties);
      // RA: a version 2 archive's `order` seeded left and right alike, so the
      // tree has to be rebuilt from the parents once they are in
      await rebuildNestedSetsAsync(CreatureProperties, archive.creature._id);
    }
    if (archive.experiences && archive.experiences.length) {
      await insertManyAsync(Experiences, archive.experiences);
    }
    if (archive.logs && archive.logs.length) {
      await insertManyAsync(CreatureLogs, archive.logs);
    }
  } catch (e) {
    // If the above fails, delete the inserted creature
    await removeCreatureWorkAsync(archive.creature._id);
    throw e;
  }
}

const restoreCreaturefromFile = new ValidatedMethod({
  name: 'Creatures.methods.restoreCreaturefromFile',
  validate: new SimpleSchema({
    'fileId': {
      type: String,
      max: 32,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 10,
    timeInterval: 5000,
  },
  async run({ fileId }) {
    // RA: server only; on Meteor 2.16 a browser simulation would end at the first await. The
    // ostrio:files calls (findOne, remove) are still sync.
    if (this.isSimulation) return;
    // fetch the file
    const file = ArchiveCreatureFiles.findOne({ _id: fileId }).get();
    if (!file) {
      throw new Meteor.Error('File not found',
        'The requested creature archive does not exist');
    }
    // Assert ownership
    const userId = file?.userId;
    if (!userId || userId !== this.userId) {
      throw new Meteor.Error('Permission denied',
        'You can only restore creatures you own');
    }

    await assertHasCharactersSlotsAsync(this.userId);

    // Read the file data
    const archive = await ArchiveCreatureFiles.readJSONFile(file);
    await restoreCreature(archive, this.userId);
    //Remove the archive once the restore succeeded
    ArchiveCreatureFiles.remove({ _id: fileId });
    // Update the user's file storage limits
    await incrementFileStorageUsedAsync(userId, -file.size);
  },
});

export default restoreCreaturefromFile;
