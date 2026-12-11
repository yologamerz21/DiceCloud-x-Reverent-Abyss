import { assert } from 'chai';
import { Random } from 'meteor/random';
import Tabletops from '/imports/api/tabletop/Tabletops';
import Creatures from '/imports/api/creature/creatures/Creatures';
import insertTabletop from '/imports/api/tabletop/methods/insertTabletop';
import updateTabletop from '/imports/api/tabletop/methods/updateTabletop';
import updateTabletopSharing from '/imports/api/tabletop/methods/updateTabletopSharing';
import removeTabletop from '/imports/api/tabletop/methods/removeTabletop';
import {
  assertCanEditTabletop,
  assertUserGameMasterOfTabletop,
} from '/imports/api/tabletop/methods/shared/tabletopPermissions';

// RA: tabletop methods run async on the server (Meteor 3 prep)
const [ownerId, gmId, playerId, strangerId, tabletopId, creatureId] =
  Array.from({ length: 6 }, () => Random.id());

async function refused(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

async function ensureUser(_id: string) {
  if (!await Meteor.users.findOneAsync(_id)) {
    await Meteor.users.insertAsync({ _id, username: `tt-${_id}`.slice(0, 30), createdAt: new Date() } as any);
  }
}

describe('Tabletop methods', function () {
  this.timeout(8000);

  before(async function () {
    for (const id of [ownerId, gmId, playerId, strangerId]) await ensureUser(id);
    await Tabletops.insertAsync({
      _id: tabletopId,
      name: 'Test table',
      owner: ownerId,
      gameMasters: [ownerId, gmId],
      players: [playerId],
      spectators: [],
      initiative: { active: false, roundNumber: 0 },
    } as any);
  });

  after(async function () {
    await Tabletops.removeAsync(tabletopId);
    await Creatures.removeAsync(creatureId);
  });

  it('only lets owners and game masters edit', function () {
    // RA: upstream refused game masters and let everyone else through
    const tabletop = Tabletops.findOne(tabletopId);
    assert.doesNotThrow(() => assertCanEditTabletop(tabletop, ownerId));
    assert.doesNotThrow(() => assertCanEditTabletop(tabletop, gmId));
    assert.throws(() => assertCanEditTabletop(tabletop, playerId), /not an owner or game master/);
    assert.throws(() => assertCanEditTabletop(tabletop, strangerId), /not an owner or game master/);
  });

  it('knows who the game masters are', function () {
    // RA: upstream threw for game masters instead of for everyone else
    assert.doesNotThrow(() => assertUserGameMasterOfTabletop(tabletopId, gmId));
    assert.throws(() => assertUserGameMasterOfTabletop(tabletopId, playerId), /not a game master/);
  });

  it('lets a game master rename the tabletop', async function () {
    await (updateTabletop as any)._execute({ userId: gmId }, { _id: tabletopId, path: ['name'], value: 'Renamed' });
    assert.equal((await Tabletops.findOneAsync(tabletopId))?.name, 'Renamed');
  });

  it('refuses a stranger renaming the tabletop', async function () {
    const error = await refused(() => (updateTabletop as any)._execute(
      { userId: strangerId }, { _id: tabletopId, path: ['name'], value: 'Hijacked' }
    ));
    assert.exists(error);
    assert.equal((await Tabletops.findOneAsync(tabletopId))?.name, 'Renamed');
  });

  it('refuses a stranger making themselves a game master', async function () {
    const error = await refused(() => (updateTabletopSharing as any)._execute(
      { userId: strangerId }, { tabletopId, userId: strangerId, role: 'gameMaster' }
    ));
    assert.exists(error);
    assert.notInclude((await Tabletops.findOneAsync(tabletopId))?.gameMasters ?? [], strangerId);
  });

  it('lets the owner share the tabletop with a player', async function () {
    await (updateTabletopSharing as any)._execute(
      { userId: ownerId }, { tabletopId, userId: strangerId, role: 'player' }
    );
    assert.include((await Tabletops.findOneAsync(tabletopId))?.players ?? [], strangerId);
  });

  it('refuses a new tabletop past the tier limit', async function () {
    // The Codex Bearer tier has no tabletop slots
    const error: any = await refused(() => (insertTabletop as any)._execute({ userId: strangerId }, {}));
    assert.match(error?.reason ?? error?.message ?? '', /maximum number of tabletops/);
  });

  it('removes the tabletop for the owner and frees its creatures', async function () {
    await Creatures.insertAsync({
      _id: creatureId, name: 'Table guest', owner: playerId, tabletopId,
      readers: [], writers: [], settings: {},
    } as any, { bypassCollection2: true } as any);

    const error = await refused(() => (removeTabletop as any)._execute({ userId: gmId }, { tabletopId }));
    assert.exists(error, 'only the owner can remove it');

    await (removeTabletop as any)._execute({ userId: ownerId }, { tabletopId });
    assert.notExists(await Tabletops.findOneAsync(tabletopId));
    // RA: upstream cleared a `tabletop` field, leaving `tabletopId` pointing at the deleted tabletop
    assert.notExists((await Creatures.findOneAsync(creatureId))?.tabletopId);
  });
});
