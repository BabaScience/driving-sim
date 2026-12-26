# Infolle, a manual driving simulator in Rome
Manual driving practice in the browser, on the real streets of Rome, everywhere inside the ring road (GRA).

- **Open:** double-click `Start.command`, or run `npm run dev` and go to http://127.0.0.1:5199
- **Driving lesson:** about 10 minutes with a speaking instructor: directions, pull over, emergency stop, final parking, report
- **Mock driving test:** directions only; one serious mistake fails it
- **Drive to a destination:** the first card in the menu, key M or a click on the phone opens a map of Rome. `src/atlas.ts` searches streets, house numbers and places and works out the way, `src/maps.ts` draws the map, `src/review.ts` watches the drive and gives the marks. Data: `public/roma/net.bin` and `places.bin`, rebuilt with `tools/rome/net.mjs` and `tools/rome/places.mjs`. Test in the page: `tests/trip.js`, `trips.js` (robot drives whole trips), `why.js` (explains every fine)
- **Landing page:** `patente/index.html` with `src/site/` (the 3D gear lever is `leva.ts`), pictures in `public/patente/`, not kept offline. Add `?da=name` to a link to count visits by source. `api/join.js` is the launch email list: closed until the database is connected and `CONTACT_NAME` and `CONTACT_EMAIL` are set in Vercel. Read it with `npm run list`, remove a person with `npm run list -- --remove address`
- **Music:** turn the key, press the radio, turn the right knob to change station. Add your own songs in the menu; they stay in this browser
- **Level:** players only get Real (you work the clutch and gears). Easy and Medium still exist in the code for tests. Button lists live in `src/guide.ts`, the lent foot in `src/assist.ts`
- **Controller test:** load `tests/pad.js` in the page in dev mode, then `await padTest()`
- **Controller tutorial:** `src/tutorial.ts`, one step per button and level; with a controller connected the menu offers it first. Test: load `tests/tour.js`, then `await tourTest('real')`
- **Keyboard:** `src/keyboard.ts` draws the keys, writes [Maiusc] in a sentence as a key and lights up what an instruction asks for; `input.hands` says what the driver is using. Test: `node tests/keys.mjs URL tour|drive|swap|pad|look [folder]`.
- **Language:** everything the driver reads or hears is Italian; code and tests stay in English
- **Right of way:** `src/priority.ts` decides who goes first at every junction (sign, then bigger road, then the right; a left turn waits for oncoming cars). The other drivers, the fines, the instructor and the robot driver all ask it. Side streets that meet a bigger road without a sign on OpenStreetMap get a give-way sign: these are assumed, not checked on site
- **Parking coach:** `src/parking.ts` gives one instruction at a time from where the car really is, and learns how early to say stop. Test every lesson with a driver that only obeys the coach: load `tests/lessons.js`, then `await lessonTest('bay', 'easy')`; `{react: .9}` makes the driver slow, `{wobble: 1}` clumsy
- **Sound:** `src/enginevoice.ts` computes engine, starter, gear whine and horn; no recordings. `tests/sound.test.ts` measures it
- **Menu:** cards over a slow camera moving through the streets (`src/showcase.ts`); `src/menupad.ts` lets the controller choose. Card pictures are screenshots in `public/menu`
- **App:** `public/app.webmanifest`, icons in `public/icons`. `tools/sw.js` keeps the whole game on the computer; the build fills in its file list. A new version downloads only changed files and asks before switching. `src/app.ts` has install and full screen (key T)
- **Loading:** `src/net.ts` fetches a file again when it breaks or goes silent, and drives the percentage in the menu.
- **Tests:** `npm test` (car physics, routes, licence rules). `tests/drive.js` is a robot driver for whole lessons: load it in the page in dev mode, then `await drive({ wall: 15000 })`; options `level`, `exam`, `ignore`, `nobelt`, `nosignal`, `slow`
- **Play log:** `src/play.ts` sends small anonymous events to `api/log.js`, which keeps them 60 days in an Upstash Redis database connected in Vercel (off while there is none; publish again after connecting it). Read a summary with `npm run plays 7`; the key is in `.env`, never in git. Players can switch it off in the settings
- **Reports:** the Segnala button (`src/reports.ts`) sends what players liked, disliked or found broken to `api/report.js`, kept 180 days in the same database. Without a database a report waits in the player's browser. Read them with `npm run reports 30`.
- **Signs and markings:** `tools/rome/signs.mjs` adds the signs, limits, lanes and banned turns mapped in OpenStreetMap; `src/signs.ts` draws them and `src/signage.ts` places them. What the map does not hold follows the rules of the Codice della strada and is not a survey of the real street.

## Code
`src/garage.ts` the six cars you can drive (engine, gears, weight, sound, interior) · `physics.ts` how a car moves · `cabin.ts` interiors and controls · `world.ts` streets, signs, parked cars · `buildings.ts` houses · `scenery.ts` street details, ground and grass · `post.ts` camera finish (contact shadows, glow) · `phone.ts` navigator · `cars.ts` other cars · `carmodel.ts` shape helpers and paint colours · `traffic.ts` drivers · `people.ts` pedestrians (where they walk) · `crowd.ts` how they are drawn · `police.ts` + `law.ts` offences, points, fines · `route.ts` + `instructor.ts` + `voice.ts` lessons · `music.ts` radio and songs · `input.ts` controller

## Data
- Streets, buildings, shops, bus stops: © OpenStreetMap contributors, ODbL, from the Geofabrik extract of central Italy in `data/rome`. Rebuild all of Rome in about 100 seconds: `node tools/rome/extract.mjs`, then `node --max-old-space-size=9000 tools/rome/build.mjs`
- Ground height: public elevation tiles (Terrain Tiles) in `data/rome/dem`
- Area: 1,841 squares of 440 m in `public/roma`, one file each, plus `index.json` with the far hills. The page keeps 4 x 4 squares around the car and builds the next ones in a background worker (`src/build.worker.ts`), so everything else keeps running
- Starting places: `src/places.ts`; pictures in `public/menu/zone-*.webp`
- Big model and sky files are packed: run `node tools/pack.mjs` after rebuilding them
- Around Via Rivisondoli only: building heights, tree positions and crown sizes, meadow, earth and paved yards were measured by `tools/build-aerial.mjs` from the 2023 aerial photo of the Region; the photo itself is not part of the game. Elsewhere heights come from the map where known and are estimated where not, and some trees are estimated
- Photo materials and skies: Poly Haven, CC0
- People: 12 characters and their walks from Microsoft Rocketbox (https://github.com/microsoft/Microsoft-Rocketbox), MIT licence, may be sold; `public/people/LICENSE.txt` must ship with the game. Originals (761 MB) in `data/rocketbox`, not in git. Rebuild the light versions with `tools/build-people.sh` (needs Blender). To look at them: load `tests/look.js` and `tests/people.js`, start a lesson, then `await lineUp(0, 6)`
- Other cars: 8 brand-free models, "Generic passenger car pack" by Comrade1280 and "Milano '95 - Low poly model" by Daniel Zhabotinsky (Sketchfab, CC BY 4.0: may be sold, authors must stay named; `public/cars/LICENSE.txt` ships with the game). Originals in `data/cars`, not in git. Rebuild with `blender -b --python tools/build-cars.py`; loaded by `src/cars.ts`. See them side by side with `carRow` in `tests/cars.js`
- Radio: live public streams of the stations; check each station's terms before selling

## Limits
- The publish copy is about 97 MB; the free Vercel plan stops at 100 MB. Make files smaller before adding big ones
- Motorways, trunk roads and tunnels are left out; streets that cross over other streets on a bridge are drawn at ground level (about 200 places); river bridges are real
- Fines and points in `law.ts` come from public summaries of the Codice della Strada, not the official text. An unconfirmed amount is shown as unconfirmed
- Heights are estimates: shadow lengths calibrated on the 25 buildings whose floors the map knows; houses without a clean shadow take their neighbours' height
- Other cars: no driver is visible behind the dark glass, there is no delivery van, and all cars of one model share one number plate
- Building fronts, traffic-light timing and the exact place of some signs are invented where the map has no data
- One of the six cars, "Cubetta 1.2", has the size and cabin layout of a small Italian city car; no car carries a real brand

## Realtà virtuale con il telefono

Il PC guida e disegna una immagine per occhio (`src/vr.ts`); il telefono nel visore la mostra attraverso le lenti e manda indietro i movimenti della testa (`vr/index.html`, `src/vrphone.ts`). Il video va direttamente da un dispositivo all'altro (WebRTC); `api/pair.js` serve solo a farli incontrare con un codice, senza database. Ogni immagine porta il numero della posizione della testa per cui è stata disegnata, così il telefono la gira al volo e la testa non sente il ritardo. Le scritte nell'auto sono in `src/glass.ts`. Prova con due Chrome: `node tests/vr.mjs http://127.0.0.1:5199/ [cartella]`.
