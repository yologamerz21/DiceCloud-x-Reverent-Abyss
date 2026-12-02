# Production deployment (Oracle A1)

This kit runs the Reverent Abyss fork on the Oracle A1 for real players. It builds on the ARM proof of concept in `../arm-poc`, which passed on the A1, and adds what the test left out:

| | Proof of concept | This kit |
|---|---|---|
| Access | SSH tunnel only | Public HTTPS on your domain (Caddy, automatic Let's Encrypt certificates) |
| Database | No password | Root and app passwords, replica set keyfile; never published |
| Uploads | Inside the container, lost on rebuild | `files` volume (`fileStoragePath` setting) |
| Backups | None | `backup.sh` / `restore.sh`, nightly cron |
| Links and email | Point at dicecloud.com | Use your domain (`ROOT_URL`) |

The image is the same Node 14 + native-rebuild recipe as the proof of concept. Run every command on the A1 unless it says "on your PC".

**HTTPS: two ways.** The app always listens on `127.0.0.1:3000`. Either:
- **Caddy installed on the host** (e.g. behind Cloudflare with an Origin Certificate), with `reverse_proxy localhost:3000`. Start the stack normally; the kit's own Caddy stays off.
- **The kit's Caddy container**, which gets Let's Encrypt certificates itself. Add `--profile caddy` to every `docker compose up`, and set `ACME_EMAIL` in `.env`.

## 0. Before you start

- The A1 instance from the proof of concept, with Docker installed (proof of concept README, step 2).
- The Always Free guard rails from the proof of concept README (budget alert, quotas).
- **Recommended:** upgrade the Oracle account to Pay-As-You-Go. Oracle can reclaim idle Always Free instances on free accounts; PAYG stops that and stays $0 inside the free limits.

Stop the proof of concept so its port and memory are free. `-v` deletes its test database:

```bash
cd ~/arm-poc && docker compose down -v
```

## 1. Get a domain

The site needs a name for HTTPS. Either:
- **Free:** sign in at duckdns.org, create a subdomain (e.g. `reverentabyss.duckdns.org`) and set its IP to the A1's public IP.
- **Your own domain:** add an `A` record pointing at the A1's public IP.

Check it from your PC; the address shown should be the A1's:

```bash
nslookup yourname.duckdns.org
```

## 2. Get the app bundle (on your PC)

Build from `ra-main`:
1. GitHub → Actions → **Build server bundle** → Run workflow, on branch `ra-main`. It takes 20–45 minutes.
2. Download the `app-bundle` artifact and unzip it to get `app.tar.gz`.

## 3. Open the firewall

Two layers, and both matter:

1. **Oracle console:** Networking → Virtual Cloud Networks → your VCN → the public subnet → its Security List → Add Ingress Rules. Add source `0.0.0.0/0`, TCP, destination port `80`; and again for `443`.
2. **The instance:** Oracle's Ubuntu image has its own iptables rules. Docker's published ports usually get through by themselves; if step 7's HTTPS check fails, add:
   ```bash
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
   ```
   ```bash
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
   ```
   ```bash
   sudo netfilter-persistent save
   ```

## 4. Copy the kit (on your PC)

From the repo root. The whole `deploy` folder goes, because the image reuses the rebuild tools in `arm-poc`:

```bash
scp -r deploy ubuntu@YOUR_A1_IP:~/
```

```bash
scp app.tar.gz ubuntu@YOUR_A1_IP:~/deploy/production/dist/
```

(Create `dist` first with `ssh ubuntu@YOUR_A1_IP mkdir -p deploy/production/dist` if `scp` complains.)

## 5. Secrets

```bash
cd ~/deploy/production && cp .env.example .env
```

Make two passwords and paste them into `.env` as `MONGO_ROOT_PASSWORD` and `MONGO_APP_PASSWORD`, then set `DOMAIN` (and `ACME_EMAIL` if you use the kit's Caddy):

```bash
openssl rand -hex 24
```

```bash
nano .env
```

Create the database keyfile. Mongo refuses it unless only its own user (uid 999) can read it:

```bash
openssl rand -base64 756 > mongo-keyfile && chmod 400 mongo-keyfile && sudo chown 999:999 mongo-keyfile
```

Keep `.env` and `mongo-keyfile` private and backed up somewhere safe: without them you can't log in to the database.

## 6. Start

You can bring up the database on its own first and check it (see the checks below), then the app:

```bash
docker compose up -d mongo
```

```bash
docker compose up -d --build
```

(With the kit's Caddy: `docker compose --profile caddy up -d --build`.)

The first build recompiles the native modules and takes a few minutes, as in the proof of concept. Watch for `OK fibers` and `OK bcrypt` in the build output. On the first start, Mongo creates the root user and the app's own user (`mongo-init/create-app-user.js`) and starts the replica set.

## 7. Automated checks

```bash
sh smoke-test.sh
```

It checks the containers, the database login and replica set, the app, that uploads can be written, and that `https://DOMAIN` answers. If HTTPS fails, check DNS (step 1), the firewall (step 3) and:

```bash
docker compose logs caddy
```

## 8. Manual checks

1. Browse to `https://DOMAIN` and register. With `MAIL_URL` empty, emails go to the logs; find the verification link with:
   ```bash
   docker compose logs dicecloud | grep -i -A3 verify
   ```
2. Create a character, roll an ability: the log should show **2d10** with the RA modifier.
3. Upload a character image, then restart the app and check the image is still there:
   ```bash
   docker compose restart dicecloud
   ```
4. Open an invite dialog: the link should start with `https://DOMAIN/invite/`.

## 9. Backups

Make one now and confirm both files appear in `backups/`:

```bash
sh backup.sh
```

Test a restore once, before players rely on it (it asks for confirmation, and replaces the live data with the backup):

```bash
sh restore.sh 20261116-031500
```

Nightly at 03:15, keeping the newest 14:

```bash
crontab -e
```

Add this line:

```
15 3 * * * cd /home/ubuntu/deploy/production && sh backup.sh >> backups/backup.log 2>&1
```

**Copy backups off the instance.** If Oracle reclaims or loses the instance, backups on it go too. Simplest, from your PC every week or so:

```bash
scp -r ubuntu@YOUR_A1_IP:~/deploy/production/backups ./ra-backups
```

Oracle Object Storage (20 GB in Always Free) with `rclone` can automate this later.

## 10. Email (optional)

Players can register without it (you pass on verification links from the logs). For real emails, set `MAIL_URL` in `.env` to an email service's SMTP address on port 587 (Oracle blocks port 25), optionally `MAIL_FROM`, then:

```bash
docker compose up -d dicecloud
```

## 11. Updating the app

**With `update.sh` (recommended).** Run the kit from a git clone of the repo on the A1, with the GitHub CLI signed in. After merging to `ra-main`, run this one command from the clone's `deploy/production` folder:

```bash
sh update.sh
```

It does every step below for you:
1. Pulls `ra-main`.
2. Finds the bundle for that exact commit. If GitHub already built one in the last 7 days it reuses it; otherwise it starts the **Build server bundle** workflow itself (the same manual trigger as the Actions tab) and waits 20–45 minutes.
3. Downloads `app.tar.gz` straight into `dist/`.
4. Backs up, rebuilds only the app, and runs the smoke test.

Nothing runs on its own: the workflow is still started only when you run the script. Options:
- `--force-build` builds a fresh bundle even if one exists.
- `--refresh-docs` also reloads the in-app docs (see below).
- `BRANCH=name sh update.sh` deploys another branch.

**One-off setup:**
- Run `gh auth login` on the A1. The account needs access to the repo, so it can start workflows and download their artifacts.
- If your kit currently runs from a folder you copied over with `scp` (step 4), move `.env` and `mongo-keyfile` into the clone's `deploy/production` folder. The database and uploads carry over, because `docker-compose.yml` fixes the project name (`reverent-abyss`), so the volumes have the same names wherever the kit runs from. Stop the old stack first (`docker compose down`, **without** `-v`), then start it from the clone with `docker compose up -d`.

**Version numbers.** The app shows its version at the bottom of the sidebar and on the About page. Hovering over it shows the commit and branch. The version comes from `tac-v*` git tags:
- On a tagged commit it shows the number, e.g. `v1.1.0`.
- On a later commit it shows the number plus the count of changes since, e.g. `v1.1.0+3`.
- With no tag yet it shows `dev`.

To release a version, tag the commit on `ra-main` before deploying:
```bash
git tag tac-v1.1.0 && git push origin tac-v1.1.0
```
Then run `sh update.sh`. It warns if the commit it deploys has no tag. If you tag a commit that's already deployed, re-running `update.sh` reuses its bundle and only restarts the app with the new number. Your local dev app shows the version of whatever it was built from, so you can compare it with the server.

**By hand:**
1. Merge to `ra-main`, then rebuild the bundle (step 2) and copy `app.tar.gz` into `dist/` (step 4).
2. Back up, rebuild only the app, and check:
   ```bash
   sh backup.sh && docker compose up -d --build dicecloud && sh smoke-test.sh
   ```

The database and uploads live on volumes, so rebuilding the app keeps them. Never run `docker compose down -v` here: `-v` deletes the volumes.

**When an update changes the in-app docs** (`app/private/docs/defaultDocs.json`, as The Abyssal Codex rebrand does): the app only loads that file into the database when the `docs` collection is empty, so an existing server keeps showing the old docs. After the backup and rebuild, clear the collection and restart the app so it reloads them:
```bash
docker compose exec -T mongo sh -c 'mongosh --quiet -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin dicecloud --eval "db.docs.deleteMany({})"' && docker compose restart dicecloud
```
Skip this if someone has edited docs in the app as a `docsWriter`, because clearing the collection loses those edits.

## 12. Players

Send players `https://DOMAIN`. They register, then subscribe to your RA libraries once you've built and shared them.

## Known limits

- **Node 14 and Meteor 2.16 are end of life.** Fine for a small group behind HTTPS; the long-term fix is the Meteor 3 move.
- **First start of the secured database is untested on the A1.** If Mongo restarts in a loop, check `docker compose logs mongo`: the usual cause is the keyfile's owner or permissions (step 5).
- **Old browsers:** as in the proof of concept, only the modern browser build is served.
