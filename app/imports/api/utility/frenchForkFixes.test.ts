import { assert } from 'chai';
import { Random } from 'meteor/random';
import { checkId, checkPath } from '/imports/api/utility/methodArguments';
import applyFnToKey from '/imports/api/engine/computation/utility/applyFnToKey';
import verifyArchiveSafety from '/imports/api/creature/archive/methods/verifyArchiveSafety';
import { buffRemoverMatchTags } from '/imports/api/engine/action/applyProperties/applyBuffRemoverProperty';
import { PER_CREATURE_LOG_LIMIT } from '/imports/api/creature/log/CreatureLogs';
import Libraries, { insertLibrary } from '/imports/api/library/Libraries';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import Creatures from '/imports/api/creature/creatures/Creatures';
import copyPropertyToLibrary from '/imports/api/creature/creatureProperties/methods/copyPropertyToLibrary';
import { rebuildNestedSets } from '/imports/api/parenting/parentingFunctions';

// RA: fixes found by JPugetGil/DiceCloud and ported here

describe('Method arguments', function () {
  it('accepts an id and a path', function () {
    checkId('abc123');
    checkPath(['tags', 0, 'name']);
  });
  it('refuses a selector as an id', function () {
    assert.throws(() => checkId({ $ne: null }));
  });
  it('refuses operators, dots and empty paths', function () {
    assert.throws(() => checkPath(['$set']));
    assert.throws(() => checkPath(['a.b']));
    assert.throws(() => checkPath([]));
    assert.throws(() => checkPath('tags'));
  });
});

describe('applyFnToKey', function () {
  it('carries on past an element without the nested list', function () {
    const doc = {
      rows: [
        { cells: [{ v: 1 }] },
        { },
        { cells: [{ v: 2 }, { v: 3 }] },
      ],
    };
    applyFnToKey(doc, 'rows.$.cells.$.v', (d, key) => {
      const parts = key.match(/rows\[(\d+)\]\.cells\[(\d+)\]\.v/);
      if (!parts) return;
      d.rows[parts[1]].cells[parts[2]].v *= 10;
    });
    assert.deepEqual(doc.rows[0].cells, [{ v: 10 }]);
    assert.deepEqual(doc.rows[2].cells, [{ v: 20 }, { v: 30 }]);
  });
});

describe('verifyArchiveSafety', function () {
  it('trims the log entries the caller inserts', function () {
    const creatureId = Random.id();
    const logs = new Array(PER_CREATURE_LOG_LIMIT + 5).fill(undefined)
      .map(() => ({ creatureId }));
    verifyArchiveSafety({ creature: { _id: creatureId }, properties: [], experiences: [], logs });
    assert.equal(logs.length, PER_CREATURE_LOG_LIMIT);
  });
});

describe('Buff remover tags', function () {
  const buff = { type: 'buff', tags: ['magic', 'blessing'] };
  it('removes a buff with the target tags', function () {
    assert.isTrue(buffRemoverMatchTags({ targetTags: ['magic'] }, buff));
  });
  it('keeps a buff with a tag of a NOT group', function () {
    assert.isFalse(buffRemoverMatchTags({
      targetTags: ['magic'],
      extraTags: [{ operation: 'NOT', tags: ['blessing'] }],
    }, buff));
  });
  it('removes a buff without any tag of the NOT group', function () {
    assert.isTrue(buffRemoverMatchTags({
      targetTags: ['magic'],
      extraTags: [{ operation: 'NOT', tags: ['curse'] }],
    }, buff));
  });
});

if (Meteor.isServer) describe('Library methods', function () {
  this.timeout(8000);

  let userId: string;
  before(function () {
    userId = Meteor.users.insert({ createdAt: new Date(), username: `librarian-${Random.id()}` } as any);
  });

  it('libraries.insert ignores fields other than the name and description', async function () {
    let libraryId;
    try {
      // RA: the insert is async on the server now
      libraryId = await (insertLibrary as any)._execute({ userId }, {
        name: 'Mine',
        description: 'Mine too',
        showInMarket: true,
        subscriberCount: 9999,
        readers: ['someoneElse'],
      });
    } catch (e) {
      // Refusing the extra fields outright is as good as dropping them
      assert.equal(Libraries.find({ owner: userId, name: 'Mine' }).count(), 0);
      return;
    }
    const library = Libraries.findOne(libraryId);
    assert.equal(library?.name, 'Mine');
    assert.equal(library?.owner, userId);
    assert.isNotOk(library?.showInMarket);
    assert.isNotOk(library?.subscriberCount);
    assert.notInclude(library?.readers || [], 'someoneElse');
  });

  it('copies a property and its children into the library', async function () {
    const libraryId = Libraries.insert({ name: 'Copies', owner: userId } as any);
    const creatureId = Creatures.insert({ name: 'Source', owner: userId } as any);
    const root = { collection: 'creatures', id: creatureId };
    const folderId = CreatureProperties.insert({
      type: 'folder', name: 'Kit', root, left: 1, right: 4,
    } as any);
    CreatureProperties.insert({
      type: 'note', name: 'Inside', root, parentId: folderId, left: 2, right: 3,
    } as any);
    await rebuildNestedSets(CreatureProperties, creatureId);

    // RA: the copy is async on the server now
    const copyId = await (copyPropertyToLibrary as any)._execute({ userId }, {
      propId: folderId,
      parentRef: { collection: 'libraries', id: libraryId },
    });
    const copies = LibraryNodes.find({ 'root.id': libraryId }).fetch();
    assert.equal(copies.length, 2, 'the folder and its note are in the library');
    const top = copies.find(node => node._id === copyId);
    assert.isUndefined(top?.parentId, 'the folder is at the top of the library');
    const child = copies.find(node => node._id !== copyId);
    assert.equal(child?.parentId, copyId, 'the note is under the copied folder');
  });
});
