import CreatureProperties from '/imports/api/creature/creatureProperties/CreatureProperties';
import { getFilter } from '/imports/api/parenting/parentingFunctions';

export default function getParentByTag(creatureId, tag) {
  return CreatureProperties.findOne({
    ...getFilter.descendantsOfRoot(creatureId),
    removed: { $ne: true },
    inactive: { $ne: true },
    tags: tag,
  }, {
    sort: { left: 1 },
  });
}

// RA: async twin for server code moving off Fibers (Meteor 3 prep)
export function getParentByTagAsync(creatureId, tag) {
  return CreatureProperties.findOneAsync({
    ...getFilter.descendantsOfRoot(creatureId),
    removed: { $ne: true },
    inactive: { $ne: true },
    tags: tag,
  }, {
    sort: { left: 1 },
  });
}
