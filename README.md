# Colorize

A small game where you find the odd one out. You see a grid of circles, and one of them is a slightly different color. Pick it before the timer runs out.

Built with [Nuxt](https://nuxt.com) and [Nuxt UI](https://ui.nuxt.com). Scores go to a [Bunny Database](https://bunny.net/database/) (libSQL).

## How to play

A standard game is 15 rounds, in three levels of 5 rounds each:

| Rounds | Level  | Grid | Color difference (ΔE) | Time | Points for a correct pick |
| ------ | ------ | ---- | --------------------- | ---- | ------------------------- |
| 1-5    | Easy   | 3×3  | 9                     | 5s   | 5,000-10,000              |
| 6-10   | Medium | 4×4  | 6                     | 4s   | 10,000-20,000             |
| 11-15  | Hard   | 5×5  | 3.5                   | 3s   | 15,000-30,000             |

A correct pick earns half its points for being right and the other half for speed, based on how much time is left. A wrong pick or running out of time scores 0. The best possible score is 300,000.

With a keyboard, move between circles with the arrow keys and pick with Enter or Space. Your position carries over from one round to the next.

Colors are generated in OKLCH, a color space where equal steps look equally different. The odd circle differs only in lightness, by the same perceptual amount (ΔE) every round of a level, so no hue is easier or harder than another.

Because only lightness changes, the game works with most types of color blindness. `pnpm colorblind-check` checks this: it simulates protanopia, deuteranopia, tritanopia and achromatopsia and reports how big the difference looks to each. Red-green and full color blindness see the same difference as normal vision. Tritanopia sees up to about 6% less on cyan and blue hues.

When the game ends you can submit your score to the global leaderboard, or turn on automatic submission. Your own history is kept in the browser on the Statistics page, where you can also submit any of your 20 newest games within 24 hours of playing it.

## Development

Tool versions (Node 24, pnpm) are pinned in `mise.toml`.

```sh
cp .env.example .env   # then fill in the database credentials
pnpm install
pnpm dev               # http://localhost:3000
```

| Variable                     | Used for                                           |
| ---------------------------- | -------------------------------------------------- |
| `DATABASE_URL`               | `libsql://…` URL of the Bunny Database             |
| `DATABASE_FULL_ACCESS_TOKEN` | Saving scores, and running migrations on first run |
| `DATABASE_READ_ONLY_TOKEN`   | Reading the leaderboard                            |
| `NUXT_ADMIN_TOKEN`           | Unlocking `/admin`; leave empty to turn it off     |

The schema is managed by migrations in `server/database/migrations.ts`. Pending migrations run automatically the first time the server talks to the database. To change the schema, append a new migration with the next `id`; never edit one that has already run.

Other scripts:

```sh
pnpm build      # production build into .output/
pnpm preview    # run the production build
pnpm lint       # ESLint (pnpm lint:fix to fix)
pnpm format     # Prettier (pnpm format:check in CI)
pnpm typecheck  # vue-tsc
```

## Admin

`/admin` shows saved games with everything stored about them (IP, location, device, pointer input, fraud flags), totals, games per day, flag reasons and the busiest IPs. Games played with the keyboard have no pointer data, so the timing of their arrow key presses is checked instead: presses too fast or too evenly spaced for a person are flagged. The rest are listed, and can be reviewed with the "Listed, keyboard" filter. From there you can hide games from the leaderboard, put them back, or delete them.

Set `NUXT_ADMIN_TOKEN` to a long random string (`openssl rand -hex 32`) and enter it on the page; it is kept in that browser's localStorage until you press Lock. Without the variable, the page and `/api/admin/*` answer 404.

## Project layout

```
app/
  pages/          index, play, leaderboard, statistics, admin
  components/     GameSummary (end-of-game screen)
  composables/    useColorGame (game loop), useGameHistory (localStorage)
server/
  api/            GET /api/leaderboard, POST /api/scores, /api/admin/*
  utils/db.ts     libSQL client
  database/       schema migrations and the runner
shared/utils/     game rules shared by client and server (scoring, difficulty)
```

`POST /api/scores` checks every round's score against the game rules and recalculates the total on the server.
