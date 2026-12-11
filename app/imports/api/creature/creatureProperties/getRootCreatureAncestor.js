import { getCreature, getCreatureAsync } from '/imports/api/engine/loadCreatures';

export default function getRootCreatureAncestor(property) {
  return getCreature(property.root.id);
}

// RA: async twin for code moving off Fibers (Meteor 3 prep)
export function getRootCreatureAncestorAsync(property) {
  return getCreatureAsync(property.root.id);
}
