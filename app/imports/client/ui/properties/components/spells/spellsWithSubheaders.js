// RA: `key` picks what spells are grouped by: D&D spell `level` (upstream) or the
// character level a spell unlocks at, `unlockLevel` (charge spell lists)
export default function spellsWithSubheaders(spells = [], key = 'level'){
  let result = [];
  let lastSpell = undefined;
  const groupOf = spell => spell[key] || 0;
  let sortedSpells = [...spells].sort((a, b) => groupOf(a) - groupOf(b))
  sortedSpells.forEach(spell => {
    if (spell.isSubheader) return;
    if (!lastSpell || groupOf(spell) > groupOf(lastSpell)){
      result.push({
        isSubheader: true,
        level: groupOf(spell),
      });
    }
    result.push(spell);
    lastSpell = spell;
  });
  return result;
}
