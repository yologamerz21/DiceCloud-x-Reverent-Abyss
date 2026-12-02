import { assert } from 'chai';
import { parseVersion } from '/imports/constants/RA_VERSION';

// RA: the app's own version label, worked out from `git describe`
describe('TAC version label', function () {
  it('shows just the number for a tagged commit', function () {
    assert.deepEqual(parseVersion('tac-v1.0.0-0-gdfd20da6'), {
      label: 'v1.0.0', commit: 'dfd20da6', branch: undefined,
    });
  });

  it('counts changes since the last tag, without the commit', function () {
    assert.deepEqual(parseVersion('tac-v1.0.0-3-ga1b2c3d', 'ra/roll-prompt'), {
      label: 'v1.0.0+3', commit: 'a1b2c3d', branch: 'ra/roll-prompt',
    });
  });

  it('handles versions with a hyphen in them', function () {
    assert.equal(parseVersion('tac-v1.1.0-beta.2-0-gabc1234').label, 'v1.1.0-beta.2');
  });

  it('ignores the modified marker', function () {
    assert.equal(parseVersion('tac-v1.0.0-2-gabc1234-dirty').label, 'v1.0.0+2');
  });

  it('calls a build with no tag yet "dev", keeping its commit', function () {
    assert.deepEqual(parseVersion('dfd20da6'), {
      label: 'dev', commit: 'dfd20da6', branch: undefined,
    });
  });

  it('calls an unknown version "dev"', function () {
    assert.equal(parseVersion('GIT_VERSION_FAIL').label, 'dev');
    assert.equal(parseVersion('').label, 'dev');
    assert.equal(parseVersion(undefined).label, 'dev');
  });
});
