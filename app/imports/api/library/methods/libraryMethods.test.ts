import { assert } from 'chai';
import { Random } from 'meteor/random';
import Libraries, { insertLibrary, removeLibrary, updateLibraryName } from '/imports/api/library/Libraries';
import LibraryNodes, { insertNode, updateLibraryNode } from '/imports/api/library/LibraryNodes';
import copyLibraryNodeTo from '/imports/api/library/methods/copyLibraryNodeTo';
import duplicateLibraryNode from '/imports/api/library/methods/duplicateLibraryNode';

// RA: library methods run async on the server (Meteor 3 prep)

async function refused(fn: () => unknown) {
  try {
    await fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

const call = (method: any, userId: string, args: any) => method._execute({
  userId,
  unblock() { /* not a real connection */ },
}, args);

if (Meteor.isServer) describe('Library methods (async)', function () {
  this.timeout(8000);

  let ownerId: string, otherId: string;
  let libraryId: string, otherLibraryId: string, folderId: string;

  before(async function () {
    ownerId = Meteor.users.insert({ createdAt: new Date(), username: `owner-${Random.id()}` } as any);
    otherId = Meteor.users.insert({ createdAt: new Date(), username: `other-${Random.id()}` } as any);
    libraryId = await call(insertLibrary, ownerId, { name: 'Source' });
    otherLibraryId = await call(insertLibrary, otherId, { name: 'Not yours' });
    folderId = await call(insertNode, ownerId, {
      libraryNode: { type: 'folder', name: 'Kit', tags: [] },
      parentRef: { collection: 'libraries', id: libraryId },
    });
    await call(insertNode, ownerId, {
      libraryNode: { type: 'note', name: 'Inside', tags: [] },
      parentRef: { collection: 'libraryNodes', id: folderId },
    });
  });

  it('inserts libraries and nodes', async function () {
    assert.equal((await Libraries.findOneAsync(libraryId))?.owner, ownerId);
    const inside = await LibraryNodes.findOneAsync({ 'root.id': libraryId, name: 'Inside' });
    assert.equal(inside?.parentId, folderId);
  });

  it('refuses a stranger renaming the library', async function () {
    assert.exists(await refused(() => call(updateLibraryName, otherId, { _id: libraryId, name: 'Mine now' })));
    await call(updateLibraryName, ownerId, { _id: libraryId, name: 'Renamed' });
    assert.equal((await Libraries.findOneAsync(libraryId))?.name, 'Renamed');
  });

  it('refuses updates to a node\'s root, parent or position', async function () {
    // RA: these were meant to be blocked, but returned false, which ValidatedMethod ignores
    for (const path of [['root', 'id'], ['parentId'], ['left'], ['type']]) {
      assert.exists(await refused(() => call(updateLibraryNode, ownerId, {
        _id: folderId, path, value: path[0] === 'root' ? otherLibraryId : 'x',
      })), `${path.join('.')} is refused`);
    }
    const folder = await LibraryNodes.findOneAsync(folderId);
    assert.equal(folder?.root.id, libraryId, 'the node stayed in its library');
  });

  it('duplicates a node and its children', async function () {
    const copyId = await call(duplicateLibraryNode, ownerId, { _id: folderId });
    const copyChildren = await LibraryNodes.find({ parentId: copyId }).fetchAsync();
    assert.equal(copyChildren.length, 1);
    assert.equal(copyChildren[0].name, 'Inside');
  });

  it('copies a node into another library, not the source', async function () {
    const targetId = await call(insertLibrary, ownerId, { name: 'Target' });
    const before = await LibraryNodes.find({ 'root.id': libraryId }).countAsync();
    await call(copyLibraryNodeTo, ownerId, {
      _id: folderId,
      parent: { collection: 'libraries', id: targetId },
    });
    const copies = await LibraryNodes.find({ 'root.id': targetId }).fetchAsync();
    assert.equal(copies.length, 2, 'the folder and its note are in the target library');
    const top = copies.find(node => node.name === 'Kit');
    assert.notExists(top?.parentId, 'the folder is at the top of the target');
    assert.equal(copies.find(node => node.name === 'Inside')?.parentId, top?._id);
    assert.equal(await LibraryNodes.find({ 'root.id': libraryId }).countAsync(), before,
      'nothing was added to the source library');
  });

  it('refuses copying into a library the user cannot edit', async function () {
    assert.exists(await refused(() => call(copyLibraryNodeTo, ownerId, {
      _id: folderId,
      parent: { collection: 'libraries', id: otherLibraryId },
    })));
    assert.equal(await LibraryNodes.find({ 'root.id': otherLibraryId }).countAsync(), 0);
  });

  it('removes a library and its nodes for the owner only', async function () {
    assert.exists(await refused(() => call(removeLibrary, otherId, { _id: libraryId })));
    await call(removeLibrary, ownerId, { _id: libraryId });
    assert.notExists(await Libraries.findOneAsync(libraryId));
    assert.equal(await LibraryNodes.find({ 'root.id': libraryId }).countAsync(), 0);
  });
});
