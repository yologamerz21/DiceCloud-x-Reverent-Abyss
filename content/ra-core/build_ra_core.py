"""Build the RA Core library as a TAC Library Archive.

Source: docs/superpowers/specs/2026-11-03-ra-character-base-scaffold-design.md
(section numbers below refer to it).

Run:   python content/ra-core/build_ra_core.py
Output: content/ra-core/RA Core.json  (import it from TAC's Library page)
"""
import json
import random
from pathlib import Path

ID_CHARS = '23456789ABCDEFGHJKLMNPQRSTWXYZabcdefghijkmnopqrstuvwxyz'
rng = random.Random(20261203)  # fixed seed: the same blueprint gives the same file


def new_id():
    return ''.join(rng.choice(ID_CHARS) for _ in range(17))


nodes = []


def calc(text):
    return {'calculation': str(text)}


def inline(text):
    return {'text': text}


class Node:
    """Adds a node to the archive. Use as a context manager to add children."""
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


# ---------- property helpers ----------

def folder(name, description=None, **f):
    return Node('folder', name, description=inline(description) if description else None, **f)


def note(name, summary=None, description=None, **f):
    return Node('note', name,
                summary=inline(summary) if summary else None,
                description=inline(description) if description else None, **f)


def attribute(name, var, kind, base=None, description=None, **f):
    return Node('attribute', name, variableName=var, attributeType=kind,
                baseValue=calc(base) if base is not None else None,
                description=inline(description) if description else None, **f)


def counter(name, var, description=None, **f):
    """A resource that starts at 0 and is raised with its + button."""
    return attribute(name, var, 'resource', 0, description, ignoreUpperLimit=True, **f)


def effect(name, operation, amount, stats=None, tags=None, field=None):
    fields = {'operation': operation}
    if amount is not None:
        fields['amount'] = calc(amount)
    if stats:
        fields['stats'] = stats
    if tags:
        fields['targetByTags'] = True
        fields['targetTags'] = tags
        if field:
            fields['targetField'] = field
    return Node('effect', name, **fields)


def toggle(name, var=None, condition=None, show=False):
    f = {'variableName': var}
    if condition is not None:
        f['condition'] = calc(condition)
    if show:
        f['showUI'] = True
        f['disabled'] = True  # player switches start off
    return Node('toggle', name, **f)


def trigger(name, event, timing='after', condition=None, target_tags=None, silent=None, **f):
    return Node('trigger', name, event=event, timing=timing,
                condition=calc(condition) if condition else None,
                targetTags=target_tags, silent=silent, **f)


def lib_buff(name, description, tags=()):
    """A buff for the character sheet's + > Buff or Condition search. Picking it
    copies it onto the character; it shows under "Buffs and conditions" until
    its remove button takes it off. Add it again to stack it."""
    return Node('buff', name, target='self', description=inline(description),
                searchable=True, libraryTags=['buff', *tags])


def adjust(stat, amount, operation='increment'):
    return Node('adjustment', None, target='self', stat=stat, operation=operation, amount=calc(amount))


def roll(name, var, formula, silent=None):
    return Node('roll', name, variableName=var, roll=calc(formula), silent=silent)


def branch(condition):
    return Node('branch', None, branchType='if', condition=calc(condition))


def action(name, cost=None, summary=None, uses=None, reset=None, conditions=None, extra_costs=None,
           actionType='action', **f):
    consumed = []
    if cost is not None:
        consumed.append({'_id': new_id(), 'variableName': 'actionPoints', 'quantity': calc(cost)})
    for var, qty in (extra_costs or []):
        consumed.append({'_id': new_id(), 'variableName': var, 'quantity': calc(qty)})
    resources = {'itemsConsumed': [], 'attributesConsumed': consumed, 'conditions': [
        {'_id': new_id(), 'condition': calc(c), 'conditionNote': n} for c, n in (conditions or [])
    ]}
    return Node('action', name, actionType=actionType, target='self', resources=resources,
                summary=inline(summary) if summary else None,
                uses=calc(uses) if uses is not None else None, reset=reset, **f)


def slot(name, tags, quantity, slot_type=None, unique='uniqueInSlot', description=None):
    return Node('propertySlot', name, slotTags=tags, quantityExpected=calc(quantity),
                slotType=slot_type, unique=unique,
                description=inline(description) if description else None)


STATS = [
    ('Athletics', 'athletics', 'physicalStat'),
    ('Agility', 'agility', 'physicalStat'),
    ('Vitality', 'vitality', 'physicalStat'),
    ('Weapon Mastery', 'weaponMastery', 'physicalStat'),
    ('Intelligence', 'intelligence', 'mentalStat'),
    ('Wisdom', 'wisdom', 'mentalStat'),
    ('Charisma', 'charisma', 'mentalStat'),
    ('Spell Casting Ability', 'spellCastingAbility', 'mentalStat'),
]

ATTACK = dict(tags=['attackRoll'], field='attackRoll')

# =====================================================================
# The base (section 5). Fills the character's Ruleset slot (tag `base`).
# =====================================================================
with folder('R.A: Character Base',
            'The Reverent Abyss character base for The Abyssal Codex. Fill your Race, Traits, Class and Skills slots from the Character Setup folder.',
            fillSlots=True, searchable=True, libraryTags=['base']):

    with folder('Base System'):

        # ---- 5.2 HP and Stamina ----
        with folder('HP and Stamina'):
            attribute('Hit Points', 'hitPoints', 'mortalityHealth', 'trueMaxHp', reset='longRest',
                      mortalityVariableName='mortality', tags=['hitPoints'],
                      description='Current health. It can go below 0 and never above your Mortality.')
            attribute('Mortality', 'mortality', 'resource', 'hitPoints.total',
                      description='If Mortality reaches 0, you die. Lower it only with Adjustments.')
            attribute('Stamina Points', 'staminaPoints', 'healthBar', 'trueMaxSTA', reset='longRest')
            attribute('Health Die', 'healthDie', 'utility', 0,
                      'Set by your starting class (for example 8 for a D8).')
            attribute('Stamina Die', 'staminaDie', 'utility', 0,
                      'Set by your starting class (for example 12 for a D12).')
            attribute('True Max HP', 'trueMaxHp', 'stat', '25 + healthDie + vitality.modifier * level')
            attribute('True Max STA', 'trueMaxSTA', 'stat',
                      '30 + staminaDie + (vitality.modifier + athletics.modifier) * level')
            with counter('Rolled HP', 'rolledHP',
                         'Add each health-die roll here when you level up (one per level after the first, rerolling 1s), on the die of the class you took that level in.'):
                effect('Rolled Hit Points', 'add', 'rolledHP', stats=['trueMaxHp'])
            with counter('Rolled STA', 'rolledSTA',
                         'Add each stamina-die roll here when you level up (one per level after the first, rerolling 1s).'):
                effect('Rolled Stamina Points', 'add', 'rolledSTA', stats=['trueMaxSTA'])
            attribute('Max HP Damage Reduction', 'maxHpDamageReduction', 'utility', 0,
                      'Mortality lost per blow is reduced by this much.')

        # ---- Rests ----
        with folder('Long and Short Rests'):
            short_hp = 'max(level + 2 * vitality.modifier, 0)'
            short_sta = 'max(level * (athletics.modifier + vitality.modifier), 0)'
            with trigger('Short Rest', 'shortRest', 'after', silent=True):
                adjust('hitPoints', f'-{short_hp}')
                adjust('staminaPoints', f'-{short_sta}')
                note(None, f'You have regained {{{short_hp}}} HP and {{{short_sta}}} Stamina')
            long_mortality = 'max(floor(level / 2) + vitality.modifier, 3)'
            with trigger('Long Rest', 'longRest', 'before', silent=True):
                adjust('mortality', f'-{long_mortality}')
                note(None, f'You have regained {{{long_mortality}}} Mortality')

        # ---- Unconscious ----
        with toggle('Unconscious', 'unconscious', 'hitPoints.value <= 0'):
            folder('You are unconscious',
                   'An ally can stabilise you with a major action and something to stabilise with, such as bandages. Until then you lose 4 Mortality and 4 HP at the start of each turn.')
            with trigger('Dying', 'turnStart', 'after'):
                adjust('mortality', 4)
                adjust('hitPoints', 4)
                note(None, 'Dying: −4 Mortality and −4 HP.')
        with trigger('Falling Unconscious', 'damageProperty', 'after',
                     condition='hitPoints.value <= 0 && hitPoints.value + ~damage.value > 0',
                     target_tags=['hitPoints']):
            adjust('staminaPoints', '25 + 2 * level')
            adjust('mortality', '10 + floor(level / 2)')
            note(None, 'You fall unconscious: −{25 + 2 * level} Stamina and −{10 + floor(level / 2)} Mortality.')

        # ---- Stats ----
        with folder('Stats, Modifiers and Saves'):
            Node('pointBuy', 'Base Stat Selection', min=calc(2), max=calc(12),
                 values=[{'_id': new_id(), 'name': n, 'variableName': v, 'value': 2} for n, v, _ in STATS])
            for name, var, group in STATS:
                attribute(name, var, 'ability', tags=[group])
            with folder('Saving Throws'):
                for name, var, _ in STATS:
                    Node('skill', f'{name} Save', variableName=f'{var}Save', ability=var, skillType='save')

        # ---- Combat ----
        with folder('Combat'):
            attribute('Action Points', 'actionPoints', 'resource', 3, reset='turnStart',
                      description='Refills at the start of your turn. Unspent points carry past the end of your turn as reactions. Classes add +1s.')
            attribute('Speed', 'speed', 'stat', '5 + floor(athletics.modifier / 2)')
            attribute('Initiative Bonus', 'initiative', 'modifier', 'agility.modifier + wisdom.modifier')
            attribute('Hit Bonus', 'toHit', 'modifier', 0, 'Added to every attack roll.')
            attribute('Crit Chance', 'critChance', 'utility', 0, 'Each point lowers your crit target by 1 from 20.')
            attribute('Attack Stamina Surcharge', 'attackStaminaSurcharge', 'utility', 0,
                      'Added to the stamina cost of every weapon attack.')

            with folder('Spellcasting'):
                attribute('Spell Casting Modifier', 'scm', 'modifier', 0,
                          'Set by your class (for example to wisdom.modifier).')
                attribute('Spell Save DC', 'spellSaveDC', 'stat', '10 + scm')

            # Situational modifiers are searchable buffs (the "Buffs and
            # Conditions" folder below). Weapons read `mounted` in their
            # conditions (Scimitar, Lance, Morning star).
            attribute('Mounted', 'mounted', 'utility', 0, '1 while the Mounted buff is on.')

        # ---- Defensive Stats ----
        with folder('Defensive Stats'):
            attribute('Empty Hands', 'emptyHands', 'utility', 'max(hands - handsUsed, 0)')
            attribute('Evasion', 'evasion', 'stat', '4 + agility.modifier + 2 * emptyHands')
            attribute('Parry Ability Modifier', 'parryAbilityMod', 'utility', 'weaponMastery.modifier')
            attribute('Parry Weapons Held', 'parryWeaponsHeld', 'utility', 0)
            attribute('Can Parry', 'canParry', 'utility', 0)
            attribute('Parry', 'parry', 'stat', 'evasion + (parryWeaponsHeld > 0 ? parryAbilityMod : 0)')
            attribute('Partial Parry', 'partialParry', 'stat', 'parry')
            with toggle('No Parry Stat', condition='canParry == 0'):
                folder('No parry stat',
                       'You have no parry stat: attacks that clear your Evasion go straight to Partial Parry.')

        # ---- Prepare ----
        with attribute('Prepared', 'prepareStacks', 'resource', 'max(floor(weaponMastery.modifier / 2), 0)',
                       reset='turnStart', description='Prepare actions left this turn.'):
            # Partial Parry is built from Parry, so +2 Parry gives both +2
            effect('Prepared', 'add', '2 * (prepareStacks.total - prepareStacks.value)', stats=['parry'])

        # ---- General Actions ----
        with folder('General Actions'):
            with action('Move', 1, 'Move up to {speed} hexes.', uses=3, reset='turnStart'):
                pass
            action('Disengage', 1, '+3 Evasion against opportunity attacks for this move.')
            action('Prepare', 1, '+2 Parry and Partial Parry until your next turn.',
                   extra_costs=[('prepareStacks', 1)])
            action('Draw or Stow', 1, 'Draw or stow one weapon or shield, then flip its equip switch.')
            action('Control', 1,
                   "Contested Weapon Mastery check. On a success the target's action count drops by 1, and if your next action attacks it or moves, it can't opportunity attack you. Up to 2 allies attacking it may attack twice, the second for 1 action less.")
            action('Dual-Wield Follow-up', None,
                   'Attack with your second weapon as a minor action, its cost reduced by 1 (minimum 1). Until the start of your next turn, enemies with melee weapons have +3 to hit you, unless you succeeded a Control action against them.',
                   conditions=[('weaponsHeld >= 2', 'You need two weapons in hand.')])

        # ---- Wielding ----
        with folder('Wielding'):
            attribute('Hands', 'hands', 'stat', 2)
            attribute('Hands Used', 'handsUsed', 'utility', 0)
            attribute('Weapons Held', 'weaponsHeld', 'utility', 0)
            attribute('Light Weapons Held', 'lightWeaponsHeld', 'utility', 0)
            attribute('Body Armour Worn', 'bodyArmourWorn', 'utility', 0)
            with toggle('Too Many Hands', condition='handsUsed > hands'):
                folder('Too many hands', 'You are holding more than you have hands for.')
            with toggle('Too Much Armour', condition='bodyArmourWorn > 1'):
                folder('Too much armour', 'You are wearing more than one body armour.')

        # ---- Damage Engine ----
        with folder('Damage Engine',
                    'Enter the damage in Incoming Damage, then press the button for what happened.'):
            counter('Incoming Damage', 'incomingDamage')
            attribute('Parry Stamina Reduction', 'parryStaminaReduction', 'utility', 0)
            attribute('Parry Stamina Floor', 'parryStaminaFloor', 'utility', 0)
            attribute('Partial Parry HP Reduction', 'partialParryHpReduction', 'utility', 0)
            attribute('HP Damage Reduction', 'hpDamageReduction', 'utility', 0)

            def mortality_loss(hp):
                return (f'max(floor({hp} / 5) + ({hp} >= hitPoints.total / 2 ? max(10, floor({hp} / 5)) : 0)'
                        ' - maxHpDamageReduction, 0)')

            stamina_loss = 'max(half - parryStaminaReduction, min(half, parryStaminaFloor))'

            with action('Evaded'):
                note(None, 'Evaded: no effect.')
                adjust('incomingDamage', 0, 'set')
            with action('PARRY'):
                roll('Damage', 'dmg', 'incomingDamage', silent=True)
                roll('Half', 'half', 'floor(dmg / 2)', silent=True)
                roll('Stamina Lost', 'stamTaken', stamina_loss, silent=True)
                adjust('staminaPoints', 'stamTaken')
                note(None, 'Parried: Stamina −{stamTaken}')
                adjust('incomingDamage', 0, 'set')
            with action('Partial Parry'):
                roll('Damage', 'dmg', 'incomingDamage', silent=True)
                roll('Half', 'half', 'floor(dmg / 2)', silent=True)
                roll('Stamina Lost', 'stamTaken', stamina_loss, silent=True)
                roll('HP Lost', 'hpTaken', 'max(half - partialParryHpReduction - hpDamageReduction, 0)', silent=True)
                roll('Mortality Lost', 'maxHpLoss', mortality_loss('half'), silent=True)
                with branch('half >= hitPoints.total / 2'):
                    note('HEAVY BLOW')
                adjust('staminaPoints', 'stamTaken')
                adjust('hitPoints', 'hpTaken')
                adjust('mortality', 'maxHpLoss')
                note(None, 'Partial Parry: Stamina −{stamTaken}, HP −{hpTaken}, Mortality −{maxHpLoss}')
                adjust('incomingDamage', 0, 'set')
            with action('Hit'):
                roll('Damage', 'dmg', 'incomingDamage', silent=True)
                roll('HP Lost', 'hpTaken', 'max(dmg - hpDamageReduction, 0)', silent=True)
                roll('Mortality Lost', 'maxHpLoss', mortality_loss('dmg'), silent=True)
                with branch('dmg >= hitPoints.total / 2'):
                    note('HEAVY BLOW')
                adjust('hitPoints', 'hpTaken')
                adjust('mortality', 'maxHpLoss')
                note(None, 'Hit: HP −{hpTaken}, Mortality −{maxHpLoss}')
                adjust('incomingDamage', 0, 'set')

    # ---- 5.3 Character Setup ----
    with folder('Character Setup'):
        slot('Race', ['race', 'reverentAbyss'], 1)
        slot('Traits', ['characterTrait'], 'level >= 18 ? 6 : level >= 12 ? 5 : level >= 6 ? 4 : 3')
        slot('Class', ['reverentAbyss', 'class'], 0, slot_type='class')
        slot('Skills', ['raSkill'], 'level >= 24 ? 8 : level >= 18 ? 7 : level >= 12 ? 6 : level >= 6 ? 5 : 4',
             unique=None)

    # ---- 5.4 Persona ----
    with folder('Persona'):
        for name in ['Description', 'Personality Traits', 'Ideals', 'Bonds', 'Flaws']:
            note(name)

    # ---- 5.5 System Debuffs and Buffs ----
    with folder('System Debuffs and Buffs'):
        attribute('Low Stamina Multiplier', 'lowStaminaMultiplier', 'utility', 1)
        with toggle('Tired', 'tiredCheck',
                    '(staminaPoints.value <= staminaPoints.total / 2) && (staminaPoints.value > 0)'):
            effect('Tired', 'add', '-2 * lowStaminaMultiplier', stats=['evasion', 'parry', 'toHit', 'speed'])
            for tag in ['skill', 'save', 'check']:
                effect(f'Tired ({tag})', 'add', '-2 * lowStaminaMultiplier', tags=[tag])
            folder('You are tired', '−2 also applies to plain ability checks: subtract it by hand.')
        with toggle('Exhausted', 'exhausted', 'staminaPoints.value <= 0'):
            effect('Exhausted', 'add', '-4 * lowStaminaMultiplier', stats=['evasion', 'parry', 'toHit'])
            effect('Exhausted speed', 'add', '-3 * lowStaminaMultiplier', stats=['speed'])
            for tag in ['skill', 'save', 'check']:
                effect(f'Exhausted ({tag})', 'add', '-4 * lowStaminaMultiplier', tags=[tag])
            effect('Exhausted', 'disadvantage', 1, **ATTACK)
            for tag in ['skill', 'save', 'check']:
                effect(f'Exhausted ({tag})', 'disadvantage', 1, tags=[tag])
            folder('You are exhausted', 'Apply −4 and disadvantage to plain ability checks by hand.')

        with folder('Conditions'):
            # Each copy of a condition buff adds 1 to its hidden count; the
            # rules and caps live here so they apply once, however many stacks.
            attribute('Prone', 'prone', 'utility', 0, '1 while the Prone buff is on.')
            with attribute('Scorched', 'scorched', 'utility', 0, 'Scorched stacks (one per Scorched buff).'):
                with trigger('Scorched damage', 'turnStart', 'after', condition='scorched.value > 0'):
                    roll('Scorched Damage', 'scorchedDamage', '(min(scorched.value, 10))d6')
                    adjust('hitPoints', 'scorchedDamage')
                    note(None, 'Scorched: {scorchedDamage} damage. Spend a major action to remove a stack, or make a Vitality save at the end of your turn. Water ends it.')
            with attribute('Slowed', 'slowed', 'utility', 0, 'Slowed stacks (one per Slowed buff).'):
                # Parry and Partial Parry are built from Evasion, so they drop with it
                effect('Slowed', 'add', '-min(slowed.value, 5)', stats=['evasion', 'toHit', 'speed'])
            with attribute('Stunned', 'stunned', 'utility', 0, 'Stunned stacks (one per Stunned buff).'):
                with trigger('Stunned', 'turnStart', 'after', condition='stunned.value > 0'):
                    adjust('actionPoints', 'stunned.value')
                    note(None, 'Stunned: −{stunned.value} actions this turn. Remove one Stunned buff per action it took; any left carry over.')

    # ---- 5.6 Weapon Type Passives ----
    with folder('Weapon Type Passives'):
        attribute('Weapon Length', 'weaponLength', 'stat', 0)
        attribute('Polearms Held', 'polearmsHeld', 'utility', 0)
        attribute('Heavy Piercing Held', 'heavyPiercingHeld', 'utility', 0)
        attribute('Bludgeoning Held', 'bludgeoningHeld', 'utility', 0)
        with toggle('Polearms', condition='polearmsHeld > 0'):
            note('Polearm passive', 'TODO: copy the Polearm: Defensive Manoeuvre action from Character Base v2.')
        with toggle('Heavy Piercing', condition='heavyPiercingHeld > 0'):
            note('Heavy piercing passive', 'TODO: copy the two heavy-piercing triggers from Character Base v2.')
        with toggle('Bludgeoning', condition='bludgeoningHeld > 0'):
            note('Bludgeoning passive', 'TODO: copy the bludgeoning trigger from Character Base v2.')

# =====================================================================
# Buffs and Conditions: searchable from the sheet's + > Buff or Condition
# =====================================================================
with folder('Buffs and Conditions',
            'Situational buffs and conditions. Add them from the character sheet with + > Buff or Condition.'):
    with folder('Situational'):
        with lib_buff('Flanking', 'Advantage on attack rolls while you flank your target.', ['situational']):
            effect('Flanking', 'advantage', 1, **ATTACK)
        with lib_buff('Ranged with Adjacent Enemy', '3 disadvantage on ranged attacks while an enemy is next to you.', ['situational']):
            effect('Ranged with Adjacent Enemy', 'disadvantage', 3, tags=['rangedAttack'], field='attackRoll')
        with lib_buff('Surprise Round', 'Advantage on attack rolls during the surprise round.', ['situational']):
            effect('Surprise Round', 'advantage', 1, **ATTACK)
        with lib_buff('Target Unaware', '3 advantage on attacks against a target that is unaware of you.', ['situational']):
            effect('Target Unaware', 'advantage', 3, **ATTACK)
        with lib_buff('Mounted', 'You are mounted.', ['situational']):
            effect('Mounted', 'add', 1, stats=['mounted'])
        with lib_buff('Advantage', '+1 advantage on attack rolls. Add it again to stack.', ['situational']):
            effect('Advantage', 'advantage', 1, **ATTACK)
        with lib_buff('Disadvantage', '+1 disadvantage on attack rolls. Add it again to stack.', ['situational']):
            effect('Disadvantage', 'disadvantage', 1, **ATTACK)
        with lib_buff('Crit Chance', '+1 crit chance. Add it again to stack.', ['situational']):
            effect('Crit Chance', 'add', 1, stats=['critChance'])
    with folder('Conditions'):
        with lib_buff('Scorched', 'One Scorched stack: 1d6 damage per stack at the start of your turn (10 stacks at most). Spend a major action to remove a stack, or make a Vitality save at the end of your turn. Water ends it. Add it again to stack; remove one to lose a stack.', ['condition', 'debuff']):
            effect('Scorched', 'add', 1, stats=['scorched'])
        with lib_buff('Slowed', 'One Slowed stack: −1 Evasion, Parry, Partial Parry, to-hit and speed per stack (5 stacks at most). Add it again to stack.', ['condition', 'debuff']):
            effect('Slowed', 'add', 1, stats=['slowed'])
        with lib_buff('Stunned', 'One Stunned stack: −1 action at the start of your turn per stack. Remove one per action it took; any left carry over.', ['condition', 'debuff']):
            effect('Stunned', 'add', 1, stats=['stunned'])
        with lib_buff('Prone', 'Disadvantage on melee attacks. Moving costs 3 movement per hex. Your melee attacks deal ½ damage.', ['condition', 'debuff']):
            effect('Prone', 'disadvantage', 1, tags=['meleeAttack'], field='attackRoll')
            effect('Prone', 'add', 1, stats=['prone'])
        with lib_buff('Demoralised', 'Disadvantage on attacks, skills, saves and checks.', ['condition', 'debuff']):
            effect('Demoralised', 'disadvantage', 1, **ATTACK)
            for tag in ['skill', 'save', 'check']:
                effect(f'Demoralised ({tag})', 'disadvantage', 1, tags=[tag])
        with lib_buff('Rooted', "−5 to melee attacks. Your defensive stats are reduced by half your Evasion, and you can't move.", ['condition', 'debuff']):
            effect('Rooted', 'add', -5, tags=['meleeAttack'], field='attackRoll')

# =====================================================================
# 5.7 Skill templates (fill the Skills slot, tag `raSkill`)
# =====================================================================
SKILL_HELP = ('After adding it, rename the skill, set its Ability, and change "athletics" in the base value '
              'to that ability\'s variable name.')
with folder('Skill Templates'):
    for name, formula, places in [
        ('Specific skill', 'athletics.modifier', 1),
        ('Broad skill', 'floor(athletics.modifier / 2)', 1),
        ('Upgraded broad skill', 'athletics.modifier', 2),
        ('Upgraded specific skill', '2 * athletics.modifier', 2),
    ]:
        Node('skill', name, skillType='skill', ability='athletics', baseValue=calc(formula),
             description=inline(SKILL_HELP), fillSlots=True, searchable=True, libraryTags=['raSkill'],
             slotQuantityFilled=places if places > 1 else None)

# =====================================================================
# 5.8 Stat increase fillers (fill Stat Increase slots in class levels)
# =====================================================================
with folder('Stat Increases'):
    for name, var, group in STATS:
        for amount in [1, 2, 3, 10]:
            with folder(f'{name} +{amount}', fillSlots=True, libraryTags=['statIncrease', group]):
                effect(f'{name} +{amount}', 'add', amount, stats=[var])

archive = {
    'meta': {'type': 'TAC Library Archive', 'schemaVersion': 3},
    'library': {
        'name': 'RA Core',
        'description': 'Reverent Abyss character base, skill templates and stat increases for The Abyssal Codex.',
    },
    'nodes': nodes,
}

out = Path(__file__).with_name('RA Core.json')
out.write_text(json.dumps(archive, indent=2, ensure_ascii=False), encoding='utf-8')
print(f'Wrote {len(nodes)} nodes to {out}')
