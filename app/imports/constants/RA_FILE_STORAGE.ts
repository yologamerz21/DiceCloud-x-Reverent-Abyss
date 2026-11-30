import { Meteor } from 'meteor/meteor';

/**
 * Reverent Abyss file storage: where uploaded files live on disk
 *
 * Upstream keeps production uploads (user images, archived characters) at a path
 * inside the app bundle, so they're lost whenever the container is rebuilt. Set the
 * server-only setting `fileStoragePath` to an absolute directory, such as a Docker
 * volume mounted at /data/files, to keep them. Without it, the upstream path is used.
 * Uploads sent to S3 are unaffected; this is only the local copy.
 */
export function fileStoragePath(folder: string): string {
  if (Meteor.isDevelopment) return `../../../../../fileStorage/${folder}`;
  const root = Meteor.settings?.fileStoragePath;
  return root ? `${root}/${folder}` : `assets/app/${folder}`;
}
