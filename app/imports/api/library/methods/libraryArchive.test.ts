import { assert } from 'chai';
import { Random } from 'meteor/random';
import Libraries, { removeLibaryWork } from '/imports/api/library/Libraries';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import { rebuildNestedSets } from '/imports/api/parenting/parentingFunctions';
import SCHEMA_VERSION from '/imports/constants/SCHEMA_VERSION';
import {
  LIBRARY_ARCHIVE_TYPE,
  assertValidLibraryArchive,
  getLibraryArchive,
  importLibraryArchive,
} from '/imports/api/library/methods/libraryArchive';

// RA: library import and export
if (Meteor.isServer) {
  describe('Library archive', function () {
    const userId = Random.id();
    const created: string[] = [];

    function makeArchive(nodes: Record<string, any>[], extra: Record<string, any> = {}) {
      return {
        meta: { type: LIBRARY_ARCHIVE_TYPE, schemaVersion: SCHEMA_VERSION },
        library: { name: 'Archive Test', description: 'Test library' },
        nodes,
        ...extra,
      };
    }

    // A folder holding an attribute and an effect, plus a top-level note
    const sampleNodes = () => [
      { _id: 'folder1', type: 'folder', name: 'Base System', tags: [] },
      {
        _id: 'attr1', parentId: 'folder1', type: 'attribute', name: 'Evasion',
        variableName: 'evasion', attributeType: 'stat', tags: [],
        baseValue: { calculation: '4 + agility.modifier' },
      },
      {
        _id: 'effect1', parentId: 'attr1', type: 'effect', name: 'Bonus',
        operation: 'add', stats: ['evasion'], tags: [],
        amount: { calculation: '1' },
      },
      {
        _id: 'note1', type: 'note', name: 'Read me', tags: [],
        fillSlots: true, libraryTags: ['base'],
      },
    ];

    function nodesOf(libraryId: string) {
      return LibraryNodes.find({ 'root.id': libraryId }, { sort: { left: 1 } }).fetch();
    }

    after(function () {
      created.forEach(id => removeLibaryWork(id));
    });

    it('imports a tree as a new library owned by the importer', async function () {
      const libraryId = await importLibraryArchive(makeArchive(sampleNodes()), userId);
      created.push(libraryId);

      const library = Libraries.findOne(libraryId);
      assert.equal(library?.name, 'Archive Test');
      assert.equal(library?.description, 'Test library');
      assert.equal(library?.owner, userId);
      assert.isFalse(library?.public);

      const nodes = nodesOf(libraryId);
      assert.deepEqual(nodes.map(n => n.name), ['Base System', 'Evasion', 'Bonus', 'Read me']);
      const [folder, attr, effect, note] = nodes as any[];
      assert.notEqual(folder._id, 'folder1', 'ids are regenerated');
      assert.isUndefined(folder.parentId);
      assert.equal(attr.parentId, folder._id);
      assert.equal(effect.parentId, attr._id);
      assert.isUndefined(note.parentId);
      assert.equal(attr.baseValue.calculation, '4 + agility.modifier');
      assert.equal(attr.variableName, 'evasion');
      assert.isTrue(note.fillSlots);
      assert.deepEqual(note.libraryTags, ['base']);
      // Nested sets: the folder contains the attribute and the effect
      assert.isBelow(folder.left, attr.left);
      assert.isAbove(folder.right, effect.right);
      assert.isAbove(note.left, folder.right);
    });

    it('can import the same file twice', async function () {
      const first = await importLibraryArchive(makeArchive(sampleNodes()), userId);
      const second = await importLibraryArchive(makeArchive(sampleNodes()), userId);
      created.push(first, second);
      assert.notEqual(first, second);
      assert.lengthOf(nodesOf(first), 4);
      assert.lengthOf(nodesOf(second), 4);
    });

    it('exports what it imports', async function () {
      const libraryId = await importLibraryArchive(makeArchive(sampleNodes()), userId);
      created.push(libraryId);
      const archive = await getLibraryArchive(libraryId);

      assert.equal(archive.meta.type, LIBRARY_ARCHIVE_TYPE);
      assert.equal(archive.meta.schemaVersion, SCHEMA_VERSION);
      assert.equal(archive.library.name, 'Archive Test');
      assert.deepEqual(archive.nodes.map(n => n.name), ['Base System', 'Evasion', 'Bonus', 'Read me']);
      archive.nodes.forEach(node => {
        assert.notProperty(node, 'root');
        assert.notProperty(node, 'left');
        assert.notProperty(node, 'right');
      });

      // Round trip into a third library
      const copyId = await importLibraryArchive(archive, userId);
      created.push(copyId);
      const copy = nodesOf(copyId) as any[];
      assert.deepEqual(copy.map(n => n.name), ['Base System', 'Evasion', 'Bonus', 'Read me']);
      assert.equal(copy[2].parentId, copy[1]._id);
    });

    it('leaves soft-removed nodes out of the export', async function () {
      const libraryId = await importLibraryArchive(makeArchive(sampleNodes()), userId);
      created.push(libraryId);
      const note = LibraryNodes.findOne({ 'root.id': libraryId, name: 'Read me' });
      LibraryNodes.update(note!._id, { $set: { removed: true, removedAt: new Date() } }, { selector: { type: 'note' } });
      rebuildNestedSets(LibraryNodes, libraryId);
      const archive = await getLibraryArchive(libraryId);
      assert.deepEqual(archive.nodes.map(n => n.name), ['Base System', 'Evasion', 'Bonus']);
    });

    it('rejects files that are not library archives', function () {
      assert.throws(() => assertValidLibraryArchive(null), /not a library archive/);
      assert.throws(() => assertValidLibraryArchive({
        meta: { type: 'DiceCloud V2 Creature Archive', schemaVersion: SCHEMA_VERSION },
        library: { name: 'x' }, nodes: [],
      }), /not a TAC Library Archive/);
    });

    it('rejects other schema versions', function () {
      assert.throws(() => assertValidLibraryArchive(
        makeArchive([], { meta: { type: LIBRARY_ARCHIVE_TYPE, schemaVersion: SCHEMA_VERSION + 1 } })
      ), /newer version/);
      assert.throws(() => assertValidLibraryArchive(
        makeArchive([], { meta: { type: LIBRARY_ARCHIVE_TYPE, schemaVersion: SCHEMA_VERSION - 1 } })
      ), /reads version/);
    });

    it('rejects broken trees', function () {
      assert.throws(() => assertValidLibraryArchive(makeArchive([
        { _id: 'a', type: 'folder' },
        { _id: 'a', type: 'note' },
      ])), /used twice/);
      assert.throws(() => assertValidLibraryArchive(makeArchive([
        { _id: 'a', type: 'folder', parentId: 'missing' },
      ])), /isn't in the archive/);
      assert.throws(() => assertValidLibraryArchive(makeArchive([
        { _id: 'a', type: 'folder', parentId: 'b' },
        { _id: 'b', type: 'folder', parentId: 'a' },
      ])), /loop/);
      assert.throws(() => assertValidLibraryArchive(makeArchive([
        { _id: 'a', type: 'notAType' },
      ])), /unknown type/);
      assert.throws(() => assertValidLibraryArchive(makeArchive([], { library: { name: '  ' } })), /no library name/);
    });

    it('keeps nothing when a node fails the property schema', async function () {
      const before = Libraries.find({ owner: userId }).count();
      const bad = sampleNodes();
      // An attribute type that isn't allowed fails the attribute schema
      bad[1].attributeType = 'notAnAttributeType';
      let error: any;
      try {
        await importLibraryArchive(makeArchive(bad), userId);
      } catch (e) {
        error = e;
      }
      assert.match(error?.message ?? '', /could not be imported/);
      assert.equal(Libraries.find({ owner: userId }).count(), before);
      assert.equal(LibraryNodes.find({ name: 'Base System', 'root.id': { $nin: created } }).count(), 0);
    });
  });
}
