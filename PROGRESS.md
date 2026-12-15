# Kowloon 1989

## Completed

- Set up Vite, TypeScript, Three.js, local fonts and Playwright.
- Built a central shopping alley, side lanes, two noodle shops, two apartments, a long stair and a shared rooftop with water tanks. The layout is fictional.
- Added Traditional Chinese light boxes, fluorescent tubes, cable bundles, pipe collars, window grilles, air conditioners and shop fittings.
- Added textured surfaces, static vertex lighting, fog, planar reflections distorted by asphalt normals, rainfall, pipe drips and steam.
- Implemented first-person walking, running, flashlight, collision, pause and resume. Web Audio synthesizes rain, footsteps and positional shop ambience.
- Started the Vite preview on port 5173 and passed the TypeScript and production build.

## Realism and performance pass

- Added original texture atlases for shop shutters, tenement gates, kitchen supplies, household furniture and tile. Added bowls, utensils, menu boards, red lanterns, leaf geometry, drain covers, rooftop antennae, railings, pipework and tank ladders.
- Added contact shadows, screen-space occlusion, HDR highlights, lens scatter, colour grading and subtle film grain. Reflections follow the player from the street to the roof. The wet surfaces show expanding rings at rain impacts.
- Divided static batches by level and block, reduced subdivisions, cached stationary reflections and added adaptive resolution. The same 960 × 600 starting view submitted 1,549,212 vertex/index references instead of 2,548,620 across the WebGL passes in a Chromium capture. This measures geometric work, not frame rate.
- Inspected browser captures from the main alley, cross lane, shop, apartment and rooftop. Replaced the clipped skyline cylinder with a dome after inspecting the roof.
- Passed npm run build and npm test in Chromium with software WebGL. The scripted route enters a shop and a flat, climbs the stair, crosses the roof and returns. The browser test also sends movement, flashlight and pause input.

## Gameplay verification and finishing work

- Inspected the rear alley, stairs and opposing street views. Moved air conditioners out of the stair route and added a sloped handrail, gate panels, work lights, cable supports, laundry, and directional signage.
- Added projected shadows for the shop lamp and flashlight, direct lighting over wet asphalt, animated turbulent steam, positional dripping sounds, ventilation hum, rooftop wind, and footsteps that change indoors.
- Extended the browser test to traverse both shops and both flats, loop through the west lane, check collision with the noodle counter, cross the roof and return. A failed test exposed rubbish obstructing the second shop. Moved it and verified the route. The test steps animation frames explicitly, checks running speed and mute, toggles the flashlight and pauses.
- Final checks passed with npm run build and npm test. The preview returned HTTP 200 on port 5173. Vite warns about the size of the main bundle, approximately 609 kB minified or 158 kB gzipped.
- The reference demo could not finish loading under software WebGPU. Used the repository and a [published Kōenji gameplay capture](https://neongamewall.com/game/koenji-station) for comparison.

### Chromium captures from gameplay

[Main alley](docs/views/alley.png) · [Noodle counter](docs/views/shop.png) · [Apartment](docs/views/apartment.png) · [Roof](docs/views/roof.png)

## Remaining refinements

- Profile on physical GPUs and tune the reflection resolution for low-powered hardware. Give the second shop and apartment more distinct furniture and floor plans.
- A physical GPU performance comparison is unavailable in this workspace. The location is an artistic interpretation of Kowloon, with repeated rooms and some small text baked into textures.

## Run locally

Use npm ci and npm run dev -- --port 5173. For the browser checks, install Playwright Chromium and run npm test with the preview running. Click Enter City, move with WASD, look with the mouse, run with Shift, use F for the torch, M to mute and Escape to pause. The roof stair begins under the 天台 sign at the southeast corner.

## Assets

The generated storefront and furnishing atlases and sky panorama are mapped onto geometry. The generated title artwork is separate from the interactive WebGL world. Surface maps are CC0 from Poly Haven, using the 1K diffuse and OpenGL normal variants of [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004), [Cracked Concrete Wall](https://polyhaven.com/a/cracked_concrete_wall) and [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02). Fontsource supplies Barlow Condensed and Noto Sans TC. The [reference project](https://github.com/norio/tokyo-platform) informed exploration controls and reflection choices.

## Fourth-floor loop · 15 December 2026

Climb the west stair marked 西梯 or the east stair marked 天台. The stairs meet at a footbridge 12 metres above the street. Follow the red 麻將 sign to the lanterns and enter the parlour. The east stair continues to the roof.

- Added walkable landings, a second staircase, an upper room, mailboxes, fluorescent fixtures, signs and railings. Kept the ground route open beside the west stair.
- Furnished the parlour with two tables of tiles, stools, pendant lamps, a tea counter, a September 1989 calendar and a rotating fan with positional audio. The tables are scenery.
- Fixed rain under the bridge, a clipped sign and a blocked cross lane. Verified the build and Chromium route tests through both street loops, the parlour, both stairs and the roof. The JavaScript bundle is now 615 kB minified and 161 kB gzipped.
- Future refinements include more varied room layouts and hardware GPU profiling.

[Bridge](docs/views/bridge.jpg) · [Mahjong parlour](docs/views/mahjong.jpg)

## Residents and counter service · 15 December 2026

- Added ten animated residents. Two vendors stir pots and serve orders, two customers eat, four neighbours handle tiles upstairs, and two umbrella carriers cross the side lanes and step aside near the player. The characters use articulated meshes, four original generated face textures and scripted routines. The mahjong game is ambient.
- Face the red-awning counter for wonton noodles or the green-awning café for milk tea. Press E to order, wait for the serving sound and press E again to eat or drink. Orders are free and each counter resets independently.
- Added an enamel cup, bowls of noodles, tea boiler, milk tins, ceramic clinks and spatial tile sounds. Corrected hand positions, counter clearance and the pickup transition during visual checks.
- Passed npm run build and npm test. Chromium checks cover proximity, duplicate input during preparation, both orders, pickup and reset, along with the existing exploration tests. Software WebGL issued readback warnings during screenshot capture. Real GPU frame rates remain unmeasured.
- Remaining refinements include more character variations, longer routines and collision avoidance in crowded areas.

[Wonton noodles](docs/views/noodles.jpg) · [Milk tea](docs/views/milktea.jpg) · [Mahjong players](docs/views/players.jpg) · [Cross lane](docs/views/streetlife.jpg)
