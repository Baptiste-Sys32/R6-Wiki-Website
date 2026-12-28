# R6 Wiki

A free Rainbow Six Siege wiki, built by one fan: every operator, weapon, gadget, map and season in one place, on desktop or phone.

**[r6-wiki.pages.dev](https://r6-wiki.pages.dev)**

![Doc's operator page, with his quote, contents, gadget preview and info box](docs/images/operator.webp)

Up to date with Y11S4.1 (December 2026): 78 operators, 111 weapons, 17 attachments, 27 maps and all 44 seasons since Year 1.

## What's in it

**Operators.** Loadout, health and speed, unique gadget, attachments for each gun, biography, psychological report, quotes and trivia. Most also have a gadget or reveal video.

![Doc's loadout, with a drawing, damage and fire rate for each gun](docs/images/loadout.webp)

**Weapons.** Damage, fire rate, magazine and reload, plus damage dropoff, time to kill against each armor rating for most guns, the attachments that fit, and who carries the gun.

**Maps.** Floor plans for all 27 maps, with a viewer that zooms and switches floors. Bomb sites are listed for 18 of them.

![Border's floor plans](docs/images/map-floors.webp)

**Seasons.** What each operation added or reworked, with its patch history. Recent balance changes also appear on the operator, weapon or gadget they affect, linked to Ubisoft's notes.

**Your own stuff.** Star operators, maps and seasons, and write notes on their pages. It all stays in your browser, with no account, and you can download it as a backup file and restore it elsewhere.

**Search.** One box covers everything. Narrow it with `op:`, `weapon:`, `gadget:`, `map:` or `season:`, or type `random:` for a random operator.

There are dark, black and light themes, and the phone layout has its own navigation bar.

![The operator list, a loadout and a map on a phone](docs/images/phone.webp)

## Getting the data right

Most of the work is here. No single source for Siege is both complete and current, so the wiki combines three:

- **Ubisoft** has the final say. Its patch notes come first, because its own operator pages can lag behind them.
- **The Rainbow Six Wiki on Fandom** supplies most of the text, weapon stats and lore.
- **Liquipedia** supplies the patch history.

A few things that took some digging:

- Fandom writes loadouts in many different ways. The first parser only found guns for 24 of the 76 operators in the game at the time. Now all 78 have a full loadout, and the build stops if someone who should have guns shows none.
- Zofia's health and speed were out of date on both Fandom and Ubisoft's page. Cases like hers are kept in a short, commented list in [`r6-stat-truth.js`](scripts/r6-stat-truth.js), so the next sync can't undo the fix.
- Time to kill is calculated from each gun's damage and fire rate, and was checked against the values Fandom does publish.
- Some icons and attachment drawings weren't available anywhere usable, so they were added by hand. They live in [`review/local-assets`](review/local-assets).

## How it's built

The site is static: plain files on Cloudflare Pages, with no server or database. It uses React, with the page code in [`web/index.html`](web/index.html) and no bundling step.

It shares its engine with [The Entity's Wiki](https://entity-wiki.pages.dev/), my Dead by Daylight wiki. The engine handles layout, themes, storage and article pages. Everything specific to Siege sits on top.

| Folder | What's there |
|---|---|
| `scripts/` | Scrapers, corrections and build checks |
| `content/` | The collected data, as JSON |
| `web/` | The site itself |
| `web/engine/` | The engine shared with The Entity's Wiki |
| `web/games/r6/` | Siege settings: navigation, colors, storage |

### Run it locally

```bash
python3 -m http.server --directory web
```

Then open <http://127.0.0.1:8000>. The data is already in the repo, so there is nothing to install.

### Update the data

After a game patch, run the scripts in this order (they need Node 18 or newer, plus `unzip` and Python with Pillow for the images):

```bash
node scripts/sync-r6-data.js          # operators, maps, seasons
node scripts/sync-r6-weapons.js
node scripts/sync-r6-attachments.js
node scripts/sync-r6-gadgets.js
node scripts/sync-r6-ubi-guns.js
node scripts/sync-r6-liquipedia.js    # patch history
node scripts/sync-r6-videos.js
node scripts/sync-r6-lore.js
node scripts/merge-ubi-personas.js    # adds Sentry and Striker
node scripts/sync-r6-ubi-loadouts.js
node scripts/merge-ubi-personas.js    # again, with the new loadouts
node scripts/sync-r6-images.js
node scripts/apply-ubi-truth.js       # Ubisoft's values win, always last
node scripts/build-data.js
node scripts/build-sitemap.js
npm run check:data
```

New balance changes from Ubisoft's patch notes go into `apply-ubi-truth.js`, each with the version it came from.

## Credits

- Operator, map, season, weapon and lore text: [Rainbow Six Wiki](https://rainbowsix.fandom.com/) contributors, CC BY-SA.
- Patch history: [Liquipedia](https://liquipedia.net/rainbowsix/) contributors, CC BY-SA 3.0.
- Game art, videos and patch notes: Ubisoft.

This is a fan project, not affiliated with or endorsed by Ubisoft. Rainbow Six Siege and its artwork belong to Ubisoft.
