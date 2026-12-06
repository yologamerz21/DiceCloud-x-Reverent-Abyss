"""Build the RA starter character and the Draconian (Ice) library.

Outputs, next to this script:
  RA Draconian Ice.json         TAC Library Archive: the class, casting methods and
                                level 1-3 Ice spells. Import it on the Library page.
  RA Starter - Ice Draconian.json
                                DiceCloud V2 Creature Archive (same format as a
                                character export). Restore it from the Archive page.

The character is the RA Core "R.A: Character Base" (from content/ra-core/RA Core.json)
with this class filled into its Class slot, Flow of Frost chosen, and Argus's point-buy
stats. Every number is a calculation on an attribute, so it can be edited in TAC.

Run:   python content/starter-character/build_starter.py
"""
import copy
import json
import random
from pathlib import Path

HERE = Path(__file__).parent
ID_CHARS = '23456789ABCDEFGHJKLMNPQRSTWXYZabcdefghijkmnopqrstuvwxyz'
rng = random.Random(20261206)  # fixed seed: same output every run


def new_id():
    return ''.join(rng.choice(ID_CHARS) for _ in range(17))


def calc(text):
    return {'calculation': str(text)}


def inline(text):
    return {'text': text}


nodes = []


class Node:
    stack = []

    def __init__(self, type_, name=None, **fields):
        self.doc = {'_id': new_id(), 'type': type_, 'tags': fields.pop('tags', [])}
        if name is not None:
            self.doc['name'] = name
        if Node.stack:
            self.doc['parentId'] = Node.stack[-1].doc['_id']
        self.doc.update({k: v for k, v in fields.items() if v is not None})
        nodes.append(self.doc)

    def __enter__(self):
        Node.stack.append(self)
        return self

    def __exit__(self, *exc):
        Node.stack.pop()


def folder(name, description=None, **f):
    return Node('folder', name, description=inline(description) if description else None, **f)


def note(name, description):
    return Node('note', name, summary=inline(description))


def attribute(name, var, kind, base, description=None, **f):
    return Node('attribute', name, variableName=var, attributeType=kind, baseValue=calc(base),
                description=inline(description) if description else None, **f)


def counter(name, var, description=None, **f):
    return attribute(name, var, 'resource', 0, description, ignoreUpperLimit=True, **f)


def effect(name, operation, amount, stats=None, tags=None, field=None):
    f = {'operation': operation, 'amount': calc(amount)}
    if stats:
        f['stats'] = stats
    if tags:
        f.update(targetByTags=True, targetTags=tags)
        if field:
            f['targetField'] = field
    return Node('effect', name, **f)


def feature(name, description, **f):
    return Node('feature', name, description=inline(description), **f)


def toggle(name, condition):
    return Node('toggle', name, condition=calc(condition))


def trigger(name, event, timing='after', condition=None, silent=True):
    return Node('trigger', name, event=event, timing=timing,
                condition=calc(condition) if condition else None, silent=silent)


def adjust(stat, amount, operation='increment'):
    """increment: a positive amount lowers the stat, a negative one raises it."""
    return Node('adjustment', None, target='self', stat=stat, operation=operation, amount=calc(amount))


def slot(name, tags, description):
    return Node('propertySlot', name, slotTags=tags, quantityExpected=calc(1),
                unique='uniqueInSlot', hideWhenFull=True, description=inline(description))


def resources(action_size):
    return {'itemsConsumed': [], 'conditions': [], 'attributesConsumed': [
        {'_id': new_id(), 'variableName': 'actionPoints', 'quantity': calc(f'{action_size}ActionCost')}
    ]}


def spell(name, unlock, cost, size, text, damage=None, damage_type='cold', target='singleTarget',
          max_x=None, refund_on_miss=None):
    with Node('spell', name, unlockLevel=unlock, chargeCost=calc(cost),
              maxX=calc(max_x) if max_x else None,
              actionType='action', target=target, resources=resources(size) if size else None,
              summary=inline(text), tags=['iceSpell', 'draconianSpell']) as s:
        if damage:
            Node('damage', None, amount=calc(damage), damageType=damage_type, target='target')
        if refund_on_miss:
            note('Refund on a miss', f'If you score less than a hit, gain back {refund_on_miss} charge(s) '
                 f'with the + button on Charges.')
    return s


LEVEL_TIER = 'level >= 30 ? {d} : level >= 20 ? {c} : level >= 10 ? {b} : {a}'

# =====================================================================
# The Draconian Descendant (Ice) library
# =====================================================================
with Node('class', 'Draconian Descendant', variableName='draconian', color='#0277bd',
          fillSlots=True, searchable=True, libraryTags=['reverentAbyss', 'class'],
          description=inline(
              'Draconian Descendant, Ice element. Level 1 is included; add later levels from this '
              'library with the class\'s level-up button.')) as draconian_class:

    with Node('classLevel', 'Draconian Descendant', variableName='draconian', level=1,
              color='#0277bd', fillSlots=True, searchable=True,
              libraryTags=['reverentAbyss', 'draconian'], tags=['reverentAbyss', 'draconian']):

        with feature('Draconian Bloodline', 'D8 health die, D12 stamina die. +1 Athletics, +2 Vitality, +1 SCA.'):
            effect('D8 Health Die', 'base', 8, stats=['healthDie'])
            effect('D12 Stamina Die', 'base', 12, stats=['staminaDie'])
            effect('+1 Athletics', 'add', 1, stats=['athletics'])
            effect('+2 Vitality', 'add', 2, stats=['vitality'])
            effect('+1 Spell Casting Ability', 'add', 1, stats=['spellCastingAbility'])

        # Action sizes. Spells cost these in Action Points. Edit here if the rules differ.
        with folder('Action Sizes', 'Action Points each action size costs. Spells read these. '
                    'Minor is 1 (rulebook p78); moderate, major and epic are a best guess, so check them.'):
            attribute('Minor Action Cost', 'minorActionCost', 'utility', 1)
            attribute('Moderate Action Cost', 'moderateActionCost', 'utility', 2)
            attribute('Major Action Cost', 'majorActionCost', 'utility', 3)
            attribute('Epic Action Cost', 'epicActionCost', 'utility', 4)

        with feature('Spell Casting', 'You have charges equal to your SCA + SCM. Every '
                     '{chargeShrinkRate} charges you spend lowers your max by 1 until a long rest. '
                     'Prepared spells: your default actions + SCA.'):
            with folder('Charge Stats'):
                attribute('Charge Shrink Rate', 'chargeShrinkRate', 'utility', 3,
                          'Charges spent per 1 lost from your max. Casters raise this as they level.')
                counter('Charges Used', 'chargesUsed',
                        'Charges actually spent since your last long rest. Casting adds to it; forcing does not.',
                        reset='longRest')
                attribute('Charges', 'charges', 'resource',
                          'max(spellCastingAbility.modifier + scm - floor(chargesUsed / chargeShrinkRate), 0)',
                          'Max = SCA + SCM, minus 1 for every Charge Shrink Rate charges spent.')
                attribute('Charge Regen', 'chargeRegen', 'utility', LEVEL_TIER.format(a=1, b=2, c=3, d=3),
                          'Charges regained at the start of your turn (2 at L10, 3 at L20).')
                attribute('Empowering Charges', 'empoweringCharges', 'resource',
                          LEVEL_TIER.format(a=0, b=1, c=2, d=3), reset='longRest',
                          description='Spend one as you cast to empower the spell (1 at L10, +1 at L20 and L30). '
                          'Regained on a long rest.')
                counter('Fatigue', 'fatigue', 'From forced casting. Drops by Fatigue Decay each turn start.')
                attribute('Fatigue Decay', 'fatigueDecay', 'utility', LEVEL_TIER.format(a=1, b=2, c=3, d=3))
                attribute('Forced Casting', 'forcedCasting', 'utility', 0,
                          '1 if your casting method lets you force casts. Set by Forced Frost.')
                attribute('Casting Method Bonus', 'castingMethodBonus', 'utility', 0,
                          'Added to spell hit and spell DC. Set by Flow of Frost.')
                attribute('Prepared Spells', 'preparedSpells', 'utility',
                          '3 + floor(level / 5) + spellCastingAbility.modifier')

            with trigger('Recharge', 'turnStart', condition='fatigue.value < 10'):
                adjust('charges', '-chargeRegen')
            with trigger('Fatigue Decay', 'turnStart', condition='fatigue.value > 0'):
                adjust('fatigue', 'min(fatigueDecay, fatigue.value)')

            with toggle('Fatigue 1+', 'fatigue.value >= 1 && fatigue.value < 5'):
                effect('-1 Speed', 'add', -1, stats=['speed'])
                with trigger('Fatigue: stamina loss', 'turnStart'):
                    adjust('staminaPoints', 2)
            with toggle('Fatigue 5+', 'fatigue.value >= 5 && fatigue.value < 10'):
                effect('-2 Speed', 'add', -2, stats=['speed'])
                with trigger('Fatigue: stamina loss', 'turnStart'):
                    adjust('staminaPoints', 4)
            with toggle('Fatigue 10+', 'fatigue.value >= 10 && fatigue.value < 15'):
                effect('-3 Speed', 'add', -3, stats=['speed'])
                effect('-1 Action Point', 'add', -1, stats=['actionPoints'])
                with trigger('Fatigue: stamina loss', 'turnStart'):
                    adjust('staminaPoints', 6)
            with toggle('Fatigue 15+', 'fatigue.value >= 15'):
                effect('-4 Speed', 'add', -4, stats=['speed'])
                effect('-2 Action Points', 'add', -2, stats=['actionPoints'])
                with trigger('Fatigue: stamina loss', 'turnStart'):
                    adjust('staminaPoints', 8)

            with Node('spellList', 'Ice Spells', castingMode='charges', ability='spellCastingAbility',
                      chargesVariable='charges', chargesUsedVariable='chargesUsed',
                      forceVariable='fatigue', canForce=calc('forcedCasting > 0 && fatigue.value < 15'),
                      empowerVariable='empoweringCharges', maxPrepared=calc('preparedSpells'),
                      attackRollBonus=calc('scm + castingMethodBonus'),
                      dc=calc('spellSaveDC + castingMethodBonus'),
                      description=inline('Ice spells cost charges. With Forced Frost you can force a cast '
                                         'you cannot afford and gain fatigue instead.')) as ice_list:
                spell('Snowball', 1, 0, 'moderate', 'Range 5 + Athletics. 1D8 + SCM cold.', '1d8 + scm')
                spell('Ice Shard', 1, 4, 'moderate', '10 effective range, 15 max. 5D6 + SCM.', '5d6 + scm')
                spell('Chill Breath', 1, 2, 'moderate',
                      'Wide cone, 4 range. Vit save. Fail: Slowed 2 and 2D6 damage. Success: Slowed 1.', '2d6')
                spell('Freeze Weapon', 1, 2, None,
                      'Imbuement for a weapon attack, before you know the result. On a hit or better, Slowed 1. '
                      'With an Ice Blade weapon you may cast it after the result.')
                spell('Freeze Water', 1, 2, 'moderate',
                      'Freeze water within 3 range of a target hex (same body of water) for up to 5 minutes. '
                      'Recast on the ice to add 5 minutes.')
                spell('Imbue Cold', 2, 1, 'minor', 'Range 8. Afflict the target with Slowed 1.')
                spell('Frozen Touch', 2, 2, 'moderate',
                      'Melee attack (Ath + Agi) that ignores partial parries and deals no stamina damage. '
                      'On hit: 3D8 + SCM cold and Slowed 1.', '3d8 + scm', refund_on_miss=1)
                spell('Freeze Ground', 2, 2, 'moderate',
                      'Freeze ground 2 range around a point within 4 + SCM. Moving onto it: Agi save or prone and 1D4.')
                spell('Shield', 3, 3, None,
                      'Minor reaction, before you know the outcome (unless WM 13+). +3 parry and partial parry '
                      '(+4 at SCM 13-18, +5 at 19+). 1 less with an Ice Blade shield.', target='self')
                spell('Cone Of Cold', 3, 3, 'minor',
                      'Narrow cone, range 5. Auto-hits targets not on the edge without cover. 2D6 + SCM piercing.',
                      '2d6 + scm', damage_type='piercing')

        slot('Casting Method', ['draconianCastingMethod'],
             'Choose Flow of Frost or Forced Frost from the Draconian library.')

# Casting method fillers (top level of the library so they can fill the slot)
with folder('Casting Method: Flow of Frost', fillSlots=True, searchable=True,
            libraryTags=['draconianCastingMethod']) as flow:
    with feature('Flow of Frost', 'Your SCM is Wisdom. +1/+2/+3/+5 to spell hit and DC at L1/10/20/30. '
                 'Once per turn (twice at L10, 3 times at L20) when you damage a slowed enemy, roll a D6 + '
                 'their slowed stacks: on 7+ regain 1 charge.'):
        effect('SCM = Wisdom', 'base', 'wisdom.modifier', stats=['scm'])
        effect('Flow bonus', 'base', LEVEL_TIER.format(a=1, b=2, c=3, d=5), stats=['castingMethodBonus'])

with folder('Casting Method: Forced Frost', fillSlots=True, searchable=True,
            libraryTags=['draconianCastingMethod']):
    with feature('Forced Frost', 'Cast spells you cannot afford: the spell is free and you gain fatigue equal '
                 'to its cost. Not at fatigue 15+. Fatigue drops each turn start.'):
        effect('Can force casts', 'base', 1, stats=['forcedCasting'])
        note('SCM', 'Set your Spell Casting Modifier with an effect here once the rules for Forced SCM are settled.')

library_nodes = copy.deepcopy(nodes)
library = {
    'meta': {'type': 'TAC Library Archive', 'schemaVersion': 3},
    'library': {'name': 'RA Draconian Ice',
                'description': 'Draconian Descendant (Ice): class level 1, casting methods and level 1-3 Ice spells.'},
    'nodes': library_nodes,
}
(HERE / 'RA Draconian Ice.json').write_text(json.dumps(library, indent=2, ensure_ascii=False), encoding='utf-8')

# =====================================================================
# The starter character: RA Core base + the class + Flow of Frost
# =====================================================================
core = json.loads((HERE.parent / 'ra-core' / 'RA Core.json').read_text(encoding='utf-8'))['nodes']
base_root = next(n for n in core if n['type'] == 'folder' and n['name'] == 'R.A: Character Base')
children = {}
for n in core:
    children.setdefault(n.get('parentId'), []).append(n)


def subtree(root):
    out = [root]
    for c in children.get(root['_id'], []):
        out += subtree(c)
    return out


base = copy.deepcopy(subtree(base_root))

# Argus's point-buy stats (edit them on the sheet)
ARGUS_STATS = {'athletics': 9, 'agility': 7, 'vitality': 6, 'weaponMastery': 11, 'intelligence': 7,
               'wisdom': 9, 'charisma': 6, 'spellCastingAbility': 8}
for n in base:
    if n['type'] == 'pointBuy':
        for v in n['values']:
            v['value'] = ARGUS_STATS.get(v['variableName'], v['value'])

class_slot = next(n for n in base if n['type'] == 'propertySlot' and n['name'] == 'Class')
klass = copy.deepcopy(nodes[:nodes.index(flow.doc)])
klass[0]['parentId'] = class_slot['_id']
method_slot = next(n for n in klass if n['type'] == 'propertySlot' and n['name'] == 'Casting Method')
flow_nodes = copy.deepcopy(nodes[nodes.index(flow.doc):])
# keep only the Flow filler subtree
keep = {flow.doc['_id']}
flow_tree = []
for n in flow_nodes:
    if n['_id'] in keep or n.get('parentId') in keep:
        keep.add(n['_id'])
        flow_tree.append(n)
flow_tree[0]['parentId'] = method_slot['_id']

creature_id = new_id()
props = [n for n in base] + klass + flow_tree
# Inventory, as on Argus's sheet
inv = {'_id': new_id(), 'type': 'folder', 'name': 'Inventory', 'tags': []}
props.append(inv)
for name in ('Equipment', 'Carried'):
    props.append({'_id': new_id(), 'type': 'folder', 'name': name, 'tags': [], 'parentId': inv['_id']})

# Fresh ids, so the character can be restored next to the library copies
id_map = {n['_id']: new_id() for n in props}
for n in props:
    n['libraryNodeId'] = n['_id']
    n['_id'] = id_map[n['_id']]
    if n.get('parentId'):
        n['parentId'] = id_map[n['parentId']]
    n['root'] = {'collection': 'creatures', 'id': creature_id}
    for k in ('fillSlots', 'searchable', 'libraryTags'):
        n.pop(k, None)

# Nested set numbering (restoring rebuilds it anyway)
kids = {}
for n in props:
    kids.setdefault(n.get('parentId'), []).append(n)
counter_ = [0]


def number(n):
    counter_[0] += 1
    n['left'] = counter_[0]
    for c in kids.get(n['_id'], []):
        number(c)
    counter_[0] += 1
    n['right'] = counter_[0]


for top in kids[None]:
    number(top)

creature = {
    '_id': creature_id,
    'owner': 'replacedOnRestore',
    'name': 'RA Starter - Ice Draconian',
    'type': 'pc',
    'allowedLibraries': [],
    'allowedLibraryCollections': [],
    'deathSave': {'pass': 0, 'fail': 0, 'canDeathSave': True, 'stable': False},
    'denormalizedStats': {'xp': 0, 'milestoneLevels': 1},
    'damageMultipliers': {},
    'settings': {'showTreeTab': True},
    'readers': [],
    'writers': [],
    'public': False,
    'dirty': True,
}
archive = {
    'meta': {'type': 'DiceCloud V2 Creature Archive', 'schemaVersion': 3,
             'archiveDate': '2026-12-06T00:00:00.000Z'},
    'creature': creature,
    'properties': props,
    'experiences': [],
    'logs': [],
}
(HERE / 'RA Starter - Ice Draconian.json').write_text(json.dumps(archive, indent=2, ensure_ascii=False),
                                                      encoding='utf-8')
print(f'Library: {len(library_nodes)} nodes. Character: {len(props)} properties.')
