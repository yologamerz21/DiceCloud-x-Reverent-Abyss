import Tabletops, { Tabletop } from '/imports/api/tabletop/Tabletops';

type TabletopOrId = Tabletop | string | undefined;

const PERMISSION_FIELDS = { gameMasters: 1, players: 1, owner: 1, spectators: 1 };

function assertTabletopExists(tabletop: Tabletop | undefined): asserts tabletop is Tabletop {
  if (!tabletop) {
    throw new Meteor.Error('Tabletop does not exist',
      'Tabletop not found');
  }
}

function getTabletop(tabletop: TabletopOrId): Tabletop | undefined {
  if (typeof tabletop === 'string') {
    return Tabletops.findOne(tabletop, { fields: PERMISSION_FIELDS });
  } else {
    return tabletop
  }
}

// RA: async twin for server code (Meteor 3 prep)
async function getTabletopAsync(tabletop: TabletopOrId): Promise<Tabletop | undefined> {
  if (typeof tabletop === 'string') {
    return Tabletops.findOneAsync(tabletop, { fields: PERMISSION_FIELDS });
  } else {
    return tabletop
  }
}

// The checks themselves, shared by the sync and async versions

function checkUserInTabletop(tabletop: Tabletop | undefined, userId: string) {
  assertTabletopExists(tabletop);
  if (!tabletop.gameMasters.includes(userId) && !tabletop.players.includes(userId)) {
    throw new Meteor.Error('Not in tabletop',
      'You are not a game master or a player in the tabletop');
  }
}

function checkUserGameMasterOfTabletop(tabletop: Tabletop | undefined, userId: string) {
  assertTabletopExists(tabletop);
  // RA: upstream threw when the user WAS a game master
  if (!tabletop.gameMasters.includes(userId)) {
    throw new Meteor.Error('not-game-master',
      'You are not a game master in the tabletop');
  }
}

function checkCanEditTabletop(tabletop: Tabletop | undefined, userId: string) {
  assertTabletopExists(tabletop);
  // RA: upstream threw only for game masters who weren't the owner, and let everyone else
  // (players, spectators, strangers) edit the tabletop and its sharing
  if (tabletop.owner !== userId && !tabletop.gameMasters.includes(userId)) {
    throw new Meteor.Error('not-editor',
      'You are not an owner or game master of the tabletop');
  }
}

function checkUserIsTabletopOwner(tabletop: Tabletop | undefined, userId: string) {
  assertTabletopExists(tabletop);
  if (tabletop.owner !== userId) {
    throw new Meteor.Error('not-owner',
      'You are not the owner of the tabletop');
  }
}

export function assertUserInTabletop(tabletopOrId: TabletopOrId, userId: string) {
  checkUserInTabletop(getTabletop(tabletopOrId), userId);
}

export function assertUserGameMasterOfTabletop(tabletopOrId: TabletopOrId, userId: string) {
  checkUserGameMasterOfTabletop(getTabletop(tabletopOrId), userId);
}

export function assertCanEditTabletop(tabletopOrId: TabletopOrId, userId: string) {
  checkCanEditTabletop(getTabletop(tabletopOrId), userId);
}

export function assertUserIsTabletopOwner(tabletopOrId: TabletopOrId, userId: string) {
  checkUserIsTabletopOwner(getTabletop(tabletopOrId), userId);
}

export async function assertUserInTabletopAsync(tabletopOrId: TabletopOrId, userId: string) {
  checkUserInTabletop(await getTabletopAsync(tabletopOrId), userId);
}

export async function assertUserGameMasterOfTabletopAsync(tabletopOrId: TabletopOrId, userId: string) {
  checkUserGameMasterOfTabletop(await getTabletopAsync(tabletopOrId), userId);
}

export async function assertCanEditTabletopAsync(tabletopOrId: TabletopOrId, userId: string) {
  checkCanEditTabletop(await getTabletopAsync(tabletopOrId), userId);
}

export async function assertUserIsTabletopOwnerAsync(tabletopOrId: TabletopOrId, userId: string) {
  checkUserIsTabletopOwner(await getTabletopAsync(tabletopOrId), userId);
}
