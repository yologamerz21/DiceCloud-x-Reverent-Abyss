
import { incrementFileStorageUsedAsync } from '/imports/api/users/methods/updateFileStorageUsed';
import assertUserHasFileSpace from '/imports/api/files/assertUserHasFileSpace';
import { fileStoragePath } from '/imports/constants/RA_FILE_STORAGE';
let createS3FilesCollection;
if (Meteor.isServer) {
  createS3FilesCollection = require('/imports/api/files/server/s3FileStorage').createS3FilesCollection
} else {
  createS3FilesCollection = require('/imports/api/files/client/s3FileStorage').createS3FilesCollection
}

const UserImages = createS3FilesCollection({
  collectionName: 'userImages',
  // RA: production path can be moved onto a volume with the fileStoragePath setting
  storagePath: fileStoragePath('userImages'),
  onBeforeUpload(file) {
    // Allow upload files under 30MB
    if (file.size > 30_000_000) {
      return 'Images must be less than 30MB';
    }
    // Make sure the user has enough space
    assertUserHasFileSpace(Meteor.userId(), file.size);
    // Allow common image extensions
    if (!/gif|png|jpe?g|webp/i.test(file.extension || '')) {
      return 'Please upload an image file only';
    }
    return true
  },
  onAfterUpload(file) {
    if (Meteor.isServer) {
      incrementFileStorageUsedAsync(file.userId, file.size).catch(error => {
        console.error('Failed to update file storage used', error);
      });
    }
  }
});

import './methods';

export default UserImages;
