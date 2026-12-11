import { assert } from 'chai';
import { Random } from 'meteor/random';
import '/imports/api/users/Users';
import addEmail from '/imports/api/users/methods/addEmail';
import updateFileStorageUsed from '/imports/api/users/methods/updateFileStorageUsed';

// RA: user methods run async on the server (Meteor 3 prep)
const userId = Random.id();
const libraryId = Random.id();

async function refused(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

const users: any = Meteor.users;

describe('User methods', function () {
  this.timeout(8000);

  before(async function () {
    await Meteor.users.insertAsync({
      _id: userId,
      username: `um-${userId}`.slice(0, 30),
      createdAt: new Date(),
      subscribedLibraries: [],
    } as any);
  });

  after(async function () {
    await Meteor.users.removeAsync(userId);
  });

  it('subscribes to and unsubscribes from a library', async function () {
    await users.subscribeToLibrary._execute({ userId }, { libraryId, subscribe: true });
    assert.include((await Meteor.users.findOneAsync(userId) as any)?.subscribedLibraries, libraryId);
    await users.subscribeToLibrary._execute({ userId }, { libraryId, subscribe: false });
    assert.notInclude((await Meteor.users.findOneAsync(userId) as any)?.subscribedLibraries, libraryId);
  });

  it('sets and clears a preference', async function () {
    await users.setPreference._execute({ userId }, { preference: 'hidePropertySelectDialogHelp', value: true });
    assert.isTrue((await Meteor.users.findOneAsync(userId) as any)?.preferences?.hidePropertySelectDialogHelp);
    await users.setPreference._execute({ userId }, { preference: 'hidePropertySelectDialogHelp', value: false });
    assert.notExists((await Meteor.users.findOneAsync(userId) as any)?.preferences?.hidePropertySelectDialogHelp);
  });

  it('sets dark mode', async function () {
    await users.setDarkMode._execute({ userId }, { darkMode: true });
    assert.isTrue((await Meteor.users.findOneAsync(userId) as any)?.darkMode);
  });

  it('generates an API key once', async function () {
    await users.generateApiKey._execute({ userId }, {});
    const key = (await Meteor.users.findOneAsync(userId) as any)?.apiKey;
    assert.isString(key);
    await users.generateApiKey._execute({ userId }, {});
    assert.equal((await Meteor.users.findOneAsync(userId) as any)?.apiKey, key);
  });

  it('finds a user by username and checks if a name is taken', async function () {
    const username = `um-${userId}`.slice(0, 30);
    assert.equal(await users.findUserByUsernameOrEmail._execute({ userId }, { usernameOrEmail: username }), userId);
    assert.isFalse(await users.canPickUsername._execute({ userId }, { username }), 'your own name is fine');
    assert.isTrue(await users.canPickUsername._execute({ userId: Random.id() }, { username }));
  });

  it('recalculates file storage used', async function () {
    await (updateFileStorageUsed as any)._execute({ userId }, {});
    assert.equal((await Meteor.users.findOneAsync(userId) as any)?.fileStorageUsed, 0);
  });

  it('refuses adding an email when logged out', async function () {
    const error = await refused(() => (addEmail as any)._execute({}, { email: 'someone@example.com' }));
    assert.exists(error);
  });
});
