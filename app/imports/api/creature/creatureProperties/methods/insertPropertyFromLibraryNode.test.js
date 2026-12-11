import { assert } from 'chai';
import { Random } from 'meteor/random';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import Libraries, { removeLibaryWork } from '/imports/api/library/Libraries';
import { rebuildNestedSets } from '/imports/api/parenting/parentingFunctions';
import { insertPropertyFromNode, insertPropertyFromNodeAsync } from '/imports/api/creature/creatureProperties/methods/insertPropertyFromLibraryNode';

// RA: library content inserted into a slot must land on the creature, under the slot
if (Meteor.isServer) {
  describe('Insert property from library node', function () {
    // Inserting the library is slow on a cold test server
    this.timeout(20000); // RA: this suite runs early, while the cold test server is still starting
    let libraryId;
    const creatureId = Random.id();
    const root = { collection: 'creatures', id: creatureId };

    before(async function () {
      libraryId = Libraries.insert({
        name: 'Insert Test', owner: Random.id(), readers: [], writers: [], public: false,
      });
      const libRoot = { collection: 'libraries', id: libraryId };
      const outerId = Random.id();
      const baseId = Random.id();
      [
        { _id: outerId, type: 'folder', name: 'Outer', tags: [] },
        { _id: baseId, parentId: outerId, type: 'folder', name: 'Base', tags: [] },
        {
          _id: Random.id(), parentId: baseId, type: 'attribute', name: 'Speed', tags: [],
          variableName: 'speed', attributeType: 'stat', baseValue: { calculation: '5' },
        },
      ].forEach((doc, index) => {
        LibraryNodes.insert({ ...doc, root: libRoot, left: index * 2 + 1, right: index * 2 + 2 });
      });
      // RA: wait for the rebuild to be written, or the tests can find Base with no children
      await rebuildNestedSets(LibraryNodes, libraryId);
    });

    after(function () {
      removeLibaryWork(libraryId);
      CreatureProperties.remove({ 'root.id': creatureId });
    });

    // RA: the server inserts with the async version; the sync one is the browser's copy.
    // Both are run so they stay in step.
    async function insertBase(parentId, { sync = false } = {}) {
      const baseNode = LibraryNodes.findOne({ 'root.id': libraryId, name: 'Base' });
      if (sync) insertPropertyFromNode(baseNode._id, root, parentId);
      else await insertPropertyFromNodeAsync(baseNode._id, root, parentId);
      const base = CreatureProperties.findOne({ 'root.id': creatureId, name: 'Base' }, { sort: { _id: -1 } });
      return base;
    }

    it('roots every copy in the creature and puts the top one under the slot', async function () {
      const slotId = Random.id();
      const base = await insertBase(slotId);
      assert.exists(base, 'the copied folder is on the creature');
      assert.deepEqual(base.root, root);
      assert.equal(base.parentId, slotId);

      const speed = CreatureProperties.findOne({ 'root.id': creatureId, name: 'Speed' });
      assert.exists(speed);
      assert.deepEqual(speed.root, root);
      assert.equal(speed.parentId, base._id);
      assert.equal(speed.libraryNodeId, LibraryNodes.findOne({ 'root.id': libraryId, name: 'Speed' })._id);

      assert.equal(CreatureProperties.find({ 'root.id': libraryId }).count(), 0,
        'nothing is left rooted in the library');
    });

    it('leaves the top copy without a parent when inserted at the creature root', async function () {
      CreatureProperties.remove({ 'root.id': creatureId });
      const base = await insertBase(undefined);
      assert.exists(base);
      assert.notExists(base.parentId);
    });

    it('does the same with the sync copy the browser runs', async function () {
      CreatureProperties.remove({ 'root.id': creatureId });
      const slotId = Random.id();
      const base = await insertBase(slotId, { sync: true });
      assert.exists(base);
      assert.deepEqual(base.root, root);
      assert.equal(base.parentId, slotId);
      const speed = CreatureProperties.findOne({ 'root.id': creatureId, name: 'Speed' });
      assert.equal(speed?.parentId, base._id);
    });
  });
}
