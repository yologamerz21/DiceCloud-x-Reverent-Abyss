import { assert } from 'chai';
import anchoredDialogPosition from '/imports/client/ui/dialogStack/anchoredDialogPosition';

// RA: roll prompts sit next to the stat that opened them
describe('Anchored dialog position', function () {
  const viewport = { width: 1000, height: 800 };
  const dialog = { width: 300, height: 200 };

  it('places below and centred', function () {
    const source = { left: 400, top: 100, width: 200, height: 50 };
    assert.deepEqual(anchoredDialogPosition(source, dialog, viewport), { left: 350, top: 158 });
  });

  it('flips above near the bottom', function () {
    const source = { left: 400, top: 650, width: 200, height: 50 };
    assert.deepEqual(anchoredDialogPosition(source, dialog, viewport), { left: 350, top: 442 });
  });

  it('clamps at the left and right edges', function () {
    const leftSource = { left: 0, top: 100, width: 40, height: 40 };
    assert.equal(anchoredDialogPosition(leftSource, dialog, viewport).left, 8);
    const rightSource = { left: 980, top: 100, width: 20, height: 40 };
    assert.equal(anchoredDialogPosition(rightSource, dialog, viewport).left, 692);
  });

  it('never goes above the top margin when the source is off the top', function () {
    const source = { left: 400, top: -300, width: 200, height: 50 };
    assert.equal(anchoredDialogPosition(source, dialog, viewport).top, 8);
  });

  it('pins to the top margin when it fits neither way', function () {
    const source = { left: 400, top: 350, width: 200, height: 100 };
    const tall = { width: 300, height: 500 };
    assert.equal(anchoredDialogPosition(source, tall, viewport).top, 8);
  });
});
