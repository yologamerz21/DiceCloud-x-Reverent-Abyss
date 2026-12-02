/**
 * RA: The Abyssal Codex's own version label, worked out from
 * `git describe --tags --match "tac-v*" --long --always`.
 *
 *   tac-v1.0.0-0-gdfd20da6  ->  v1.0.0      (exactly a tagged release)
 *   tac-v1.0.0-3-ga1b2c3d   ->  v1.0.0+3    (three changes after v1.0.0)
 *   dfd20da6                ->  dev         (no tac-v tag yet)
 *
 * The commit is kept separately so the app can show it in a tooltip rather
 * than in the label itself.
 */
const TAGGED = /^tac-v(.+)-(\d+)-g([0-9a-f]+)(?:-dirty)?$/;
const UNTAGGED = /^([0-9a-f]{7,40})(?:-dirty)?$/;

export function parseVersion(describe, branch) {
  const text = (describe || '').trim();
  const tagged = TAGGED.exec(text);
  if (tagged) {
    const [, number, changes, commit] = tagged;
    const label = changes === '0' ? `v${number}` : `v${number}+${changes}`;
    return { label, commit, branch };
  }
  const untagged = UNTAGGED.exec(text);
  return { label: 'dev', commit: untagged ? untagged[1] : undefined, branch };
}
