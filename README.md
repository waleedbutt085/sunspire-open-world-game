# SUNSPIRE: The Saffron Steppe

An open-world browser game by **Waleed Butt**, built for the make.fun bounty *best open-world game* (`best-open-world-game-20261224-0000`).

You play **Kira**, a traveler in a cobalt cloak, crossing a sunlit Silk-Road canyon. Ride the crimson **Sand-Skiff** across golden salt-flats, read the rotating **Wind-Shift Cycle**, and align all three **Bronze Sun-Mirrors** to ignite the Sun-Observatory.

![Cover: the Sand-Skiff racing a gale toward the Sun-Observatory](screenshots/1-cover.jpg)

## Screenshots

All four frames are 1280×720 and rendered by the game itself.

| Saffron Bazaar, on foot | Skiff on the gale route | Sun map |
| --- | --- | --- |
| ![Kira on foot beside the Saffron Bazaar arch and oasis](screenshots/2-bazaar-on-foot.jpg) | ![The crimson Sand-Skiff following the gale route](screenshots/3-skiff-gale-route.jpg) | ![Full illustrated canyon map with routes and sun mirrors](screenshots/4-sun-map-complete.jpg) |

## Features

- **Open canyon world** with sandstone mesas, salt-flat basins, oasis pools, the Saffron Bazaar, the Salt Gate, the Wind-Bell Viaduct, and the Sun-Observatory.
- **On foot and on the skiff.** Walk as Kira, board the crimson Sand-Skiff, and drift across the salt-flats. A wind-gust boost helps on the gale.
- **Wind-Shift Cycle.** A rotating three-minute cycle moves through breeze, gale, and lull. Wind drives the sails, dust, banners, and bells, and the lull opens mirage salt-paths.
- **Quest: Light the Three Sun-Mirrors.** Claim the Wind-Chart at the Bazaar, align the bronze mirrors, and follow a terrain-aware route line to the Observatory.
- **Collectibles and discovery.** 10 sun-shards and 6 vistas, tracked on the HUD and the full map.
- **HUD and map.** Compass ribbon, wind dial, speed and gust meters, minimap, quest tracker, and a full-screen illustrated canyon chart.
- **Original audio.** Procedural WebAudio: a canyon wind bed, a Hijaz pluck motif, and game sound effects. No external assets.
- **Stylized Canvas 2D renderer** with cached terrain, parallax sky, extruded cliffs, and sun-beams.
- **No build step and no dependencies.** Plain HTML, CSS, and JavaScript modules, plus a tiny Node static server.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / Arrow keys | Move or steer |
| Mouse click / drag | Steer toward a point, or click a nearby skiff, mirror, or pedestal |
| `E` / Click | Board the skiff and align mirrors |
| `Space` | Wind-gust boost |
| `M` | Toggle the full canyon map |
| `P` / `Esc` | Pause |
| `V` | Mute or unmute sound |
| `Enter` | Confirm |

## Run it

Requires [Node.js](https://nodejs.org/) 22 or newer. Nothing to install.

```bash
node serve.ts
```

Then open [http://localhost:8080](http://localhost:8080) in a desktop browser. Use another port with `node serve.ts --port 3000`.

The game files live in `game/`. You can also open `game/index.html` through any static file server.

### make.fun packaging

`main.ts` copies `game/` and `screenshots/` into the make.fun output directory and writes the dossier the grader expects:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`shots.json` lists the deterministic screenshot stages (`?shot=cover|bazaar|skimmer|map&seed=1`).

## Project layout

```
game/            Playable browser game
  index.html     Page, HUD, title, pause, and victory screens
  main.js        Game loop and wiring
  world.js       Canyon world, landmarks, and collision
  physics.js     Movement, skiff drifting, wind, pickups
  renderer.js    Canvas 2D renderer
  wind.js        Wind-Shift Cycle
  quests.js      Quest chain and route line
  map-ui.js      Minimap, full map, and HUD
  camera.js      Open-world camera
  input.js       Keyboard and mouse
  audio.js       Procedural WebAudio
  entities.js    Kira, skiff, mirrors, shards
  shots.js       Deterministic screenshot staging
  styles.css     HUD and overlay styles
screenshots/     Four 1280×720 showcase frames
serve.ts         Local static server for game/
main.ts          make.fun packaging entry
shots.json       Screenshot shot list
vendor/          make.fun game library (platform helper)
```

## License

MIT. See [LICENSE](LICENSE).
