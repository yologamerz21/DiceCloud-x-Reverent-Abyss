import { check, Match } from 'meteor/check';

// RA: checks for methods that take an _id and a path from the client. Without
// them an _id could be a Mongo selector, so the update could land on another
// document than the one whose permissions were checked, and a path could hold
// operators or dots

/** An _id: a plain string */
export function checkId(_id: unknown) {
  check(_id, String);
}

/** A path into a document: a non-empty list of keys and indexes, no operators */
export function checkPath(path: unknown) {
  check(path, [Match.OneOf(String, Match.Integer)]);
  const keys = path as (string | number)[];
  if (!keys.length) {
    throw new Meteor.Error('validation-error', 'The path can\'t be empty');
  }
  for (const key of keys) {
    if (typeof key === 'string' && (!key || key.startsWith('$') || key.includes('.'))) {
      throw new Meteor.Error('validation-error', `Invalid path key: ${key}`);
    }
  }
}
