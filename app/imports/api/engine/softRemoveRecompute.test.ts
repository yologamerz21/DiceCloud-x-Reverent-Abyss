import { assert } from 'chai';
import {
  createTestCreature,
  getRandomIds,
  removeAllCreaturesAndProps,
  TestCreature,
} from '/imports/api/engine/action/functions/actionEngineTest.testFn';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { softRemove, restore } from '/imports/api/parenting/softRemove';

// RA: removing a slot filler on an open sheet must free the slot again, so
// the "fill slot" button comes back without reloading the page.
// The creature is loaded into the in-memory cache, as it is while a sheet is open.
const [creatureId, slotId, fillerId] = getRandomIds(3);

const creature: TestCreature = {
  _id: creatureId,
  props: [
    {
      _id: slotId,
      type: 'propertySlot',
      name: 'Background',
      quantityExpected: { calculation: '1' },
      children: [{
        _id: fillerId,
        type: 'folder',
        name: 'Filler',
      }],
    },
  ],
};

async function waitFor(check: () => boolean, ms = 3000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

const spaceLeft = () => CreatureProperties.findOne(slotId)?.spaceLeft;

describe('Soft removing a property recomputes the loaded creature', function () {
  this.timeout(8000);

  before(async function () {
    await removeAllCreaturesAndProps();
    await createTestCreature(creature);
  });

  it('frees the slot when its filler is removed, and fills it again on restore', async function () {
    assert.equal(spaceLeft(), 0, 'the filled slot starts full');

    softRemove(CreatureProperties, fillerId);
    await waitFor(() => spaceLeft() === 1);
    assert.equal(spaceLeft(), 1, 'removing the filler frees the slot');

    restore(CreatureProperties, fillerId);
    await waitFor(() => spaceLeft() === 0);
    assert.equal(spaceLeft(), 0, 'restoring the filler fills the slot again');
  });
});
