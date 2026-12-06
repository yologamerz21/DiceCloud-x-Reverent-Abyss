# RA starter character

`build_starter.py` writes two files from the RA Core base and the Draconian Descendant (Ice) blueprint in the script:

- **RA Starter - Ice Draconian.json**: a character archive (same format as a character export). Upload it on **My Files** (`/my-files`) with **Upload archive**, then restore it.
- **RA Draconian Ice.json**: a library archive. Import it on the **Library** page. It holds the class (level 1), the two casting methods (fill the class's Casting Method slot) and the level 1-3 Ice spells in a charge spell list.

The character has Argus's point-buy stats, Flow of Frost, and the RA Core base with Mortality. Every number is an attribute or calculation: action sizes (minor/moderate/major/epic AP), charge shrink rate, regen, fatigue decay, empowering charges, prepared spells and the Flow bonus all live in the class's folders and can be edited on the sheet or in the library.

Guesses to check: moderate, major and epic actions cost 2, 3 and 4 AP; SCA in the charge formula uses `spellCastingAbility.modifier`; Forced Frost doesn't set SCM yet.

Run: `python content/starter-character/build_starter.py`
