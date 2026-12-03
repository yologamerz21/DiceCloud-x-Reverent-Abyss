import EngineActions, { EngineAction } from '/imports/api/engine/action/EngineActions';
import mutationToPropUpdates from './mutationToPropUpdates';
import mutationToLogUpdates from '/imports/api/engine/action/functions/mutationToLogUpdates';
import { union, uniq } from 'lodash';
import CreatureLogs from '/imports/api/creature/log/CreatureLogs';
import bulkWrite from '/imports/api/engine/shared/bulkWrite';
import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import computeCreature from '/imports/api/engine/computeCreature';
import { syncLoadedCreature } from '/imports/api/engine/loadCreatures';
import { softRemove } from '/imports/api/parenting/softRemove';

export default async function writeActionResults(action: EngineAction) {
  if (!action._id) throw new Meteor.Error('type-error', 'Action does not have an _id');
  const engineActionPromise = EngineActions.removeAsync(action._id);
  const creaturePropUpdates: any[] = [];
  const removedPropIds: string[] = [];
  const logContents: any[] = [];

  // Collect all the updates, removals and log content
  action.results.forEach(result => {
    result.mutations.forEach(mutation => {
      creaturePropUpdates.push(...mutationToPropUpdates(mutation));
      mutation.removals?.forEach(removal => removedPropIds.push(removal.propId));
      logContents.push(...mutationToLogUpdates(mutation));
    });
  });
  const allTargetIds: string[] = union(...logContents.map(c => c.targetIds));

  // Write the log
  const logPromise = CreatureLogs.insertAsync({
    content: logContents,
    creatureId: action.creatureId,
    tabletopId: action.tabletopId,
    actionId: action._id,
  });

  // Write the bulk updates, force them to sequential mode means we immediately get the results
  // in the subscription, rather than waiting for oplog tailing to catch up
  const bulkWritePromise = bulkWrite(creaturePropUpdates, CreatureProperties, true);

  await Promise.all([engineActionPromise, logPromise, bulkWritePromise]);

  // RA: removals were queued as bulk deletes, which the sequential write
  // ignores, so a buff remover removed nothing. Remove them the way a user
  // would, along with their descendants
  uniq(removedPropIds).forEach(propId => {
    const prop = CreatureProperties.findOne(propId);
    if (prop && !prop.removed) softRemove(CreatureProperties, prop);
  });

  // Recompute the creatures involved
  const recomputePromises = uniq([action.creatureId, ...allTargetIds]).map(creatureId => {
    // RA: the cached creature may not have caught up with the writes above yet,
    // which left effects that read a spent resource one step behind
    syncLoadedCreature(creatureId);
    return computeCreature(creatureId);
  });

  return Promise.all(recomputePromises);
}
