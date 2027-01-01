# Tonsu Drive — Asset Register

This document tracks the origin and intended use of
visual assets distributed with Tonsu Drive.

## v1.0.0-beta.7 distribution audit

**Public release status: clearance pending for both the APK and the rendered
files in the public GitHub repository.** The verified model and platform
terms support some uses of finished renders. The available acquisition,
input and branding records are insufficient to clear this particular set.
GitHub's public `main` tree at `3232938` already contains the rendered
vehicle artwork and all six BMW MP4s. That existing publication is an
open distribution issue alongside the proposed public APK.
[Public repository tree](https://github.com/tonisuwendi/tonsu-drive/tree/3232938)

The audit covered the release-preparation tree at `3232938` and the local
unsigned release APK (`com.tonsudrive`, version code `1000007`). The Android
resource table confirms the Toyota Rush artwork, the BMW artwork, four BMW
startup MP4s and two BMW Showroom loop MP4s. The six tracked videos have no
audio streams. The APK contains no standalone `.blend`, `.gltf` or `.glb`
entries. The only tracked vehicle mesh is the separate Khronos ToyCar sample
described below.

### BMW startup model

- **Source and license.** Blendkit lists **BMW M4 Convertible** by **7K
  Studio** as Free to download under its **Royalty Free** license. The
  offline `bmw_m4_zero_purchase_poc_report.md` links the listing to
  `bk_7k_bmw_m4_free.blend`, which is referenced by the Rush3D V4 Blender
  renderer used by Cinematic V8. This base model was adapted offline for the
  startup studio shots. The audit found no platform download record tying the
  acquiring account and the terms at download to that local file.
  [Model listing](https://www.blendkit.com/asset-gallery-detail/5c87f805-21c8-4f3d-8ef5-e14707129ace/)
- **Finished renders.** Blendkit's user terms §5 and licensing FAQ allow
  rendered images and animations, including commercial use. Under that model
  license, rendered scenes may be packaged in an APK or posted as finished
  video files, subject to a valid acquisition and clearance of the other
  inputs and depicted rights. The MP4s contain rasterized frames.
  [User terms §5](https://www.blendkit.com/terms-and-conditions-2026/)
  · [Licensing FAQ](https://www.blendkit.com/docs/licenses/licensing-faq/)
- **Source redistribution.** Keep the original and adapted Blender scenes,
  separable mesh and source textures out of public distributions. The terms
  bar standalone redistribution and sublicensing of the source asset, and
  require an incorporated model to be protected against separation or export.
  [User terms §5](https://www.blendkit.com/terms-and-conditions-2026/)
  · [Royalty Free license summary](https://www.blendkit.com/docs/licenses/)

### Generated stills and Toyota Rush assets

- **BMW artwork.** The offline `bmw-m4-f82-source/README.md` identifies the
  five source PNGs as generated, and all five match the archive's
  `SHA256SUMS.txt`. The archive gives no provider, generation record or
  reference-image provenance. The license for the source PNGs remains
  unverified. This gap carries through to the dashboard WebPs, lighting
  layers, Showroom loops and startup composites that reuse them.
  [Showroom loop exporter](../tools/export_bmw_showroom_loops.py)
- **Toyota artwork.** The dashboard history identifies OpenAI ImageGen and
  a Toyota Rush reference image. The four scenes, the startup views and
  turn atlas, and the departure layers follow that image lineage. OpenAI's
  published terms assign any OpenAI interest in output to the user, to the
  extent permitted by law, and require the user to have rights to supply the
  inputs. The original Rush reference is unidentified in the available
  records, so its license and the rights in the resulting artwork remain
  unresolved for public distribution.
  [Dashboard provenance commit](https://github.com/tonisuwendi/tonsu-drive/commit/a0cace3d6ca4f9af40b7cabc243bab250aafa85b)
  · [OpenAI Terms of Use, Content](https://openai.com/policies/terms-of-use/)
- **Separate Toyota 3D model.** The offline `toyota_rush/license.txt` and
  Sketchfab listing identify **Toyota Rush** by **Sowite (@razkat90)** as
  **CC BY 4.0**. That license permits sharing and adaptation, including
  commercial use, with creator credit, a source and license link, retained
  applicable notices and an indication of changes where applicable. It
  grants no trademark rights. The audit found no evidence connecting this
  glTF or renders made from it to the shipped artwork. If that connection is
  established, record the adaptation and provide the required attribution
  with the distributed work.
  [Sketchfab model](https://sketchfab.com/3d-models/toyota-rush-1da495deefd24a9a8a0b92a2b5885be1)
  · [CC BY 4.0 legal code §§2–3](https://creativecommons.org/licenses/by/4.0/legalcode.en)

### Google Flow / Omni arrival clip

The offline `compose_bmw_cinematic_v8.py` and
`compose_m627_all_variants.py` identify
`BMW_M4_driving_forward_29eac1f4.mp4` as the Omni source. The compositor
reuses and processes pixels from its arrival frames in the shipped startup
variants. Google documents **Omni Flash 1.2** as a Flow model. The source
file and project records reviewed do not independently establish the Flow
generation or export record, the account terms that applied, or the input
references and their rights.
[Flow model documentation](https://support.google.com/flow/answer/16352836?hl=en)
· [Startup integration record](verification/bmw-cinematic-startup.md)

For commercial use, Flow directs users to Google's terms. Google makes no
ownership claim over original generated content, and its generative AI
policy prohibits infringement of others' intellectual property. Confirm the
applicable account terms and the rights in any uploaded images or video
before distributing the derived arrival. The public terms alone cannot
verify the exact clip's origin or grant rights to third-party material.
[Flow commercial-use FAQ](https://support.google.com/flow/answer/16353333?hl=en)
· [Google Terms of Service](https://policies.google.com/terms?hl=en#toc-content)
· [Generative AI Prohibited Use Policy](https://policies.google.com/terms/generative-ai/use-policy)

### Vehicle branding and release evidence

- **BMW and Toyota.** The dashboard identifies the vehicles by name. The
  BMW source archive identifies BMW and M4 badges in the driving artwork,
  and the Toyota front-render prompt specifies the Toyota oval. BMW and
  Toyota reserve rights in their marks and official media. Their site
  notices grant no project-specific permission. The use of model names as
  identifiers, badges depicted on the cars, and any official source media
  each require a basis for the intended use.
  [BMW Group legal disclaimer](https://www.bmwgroup.com/en/general/legal-disclaimer.html)
  · [Toyota site terms](https://global.toyota/en/terms-of-use/)
- **Liberty Walk.** The project identifies Liberty Walk styling for the BMW.
  Its official BMW M4 kit page reserves rights in protected designs, media
  and marks, describes uses requiring written permission, and acknowledges
  uses allowed by applicable law. The project records reviewed contain no
  permission covering the kit styling, name or any depicted marks.
  Establish what the finished renders portray and the rights or applicable
  permitted-use basis for each use.
  [LB-WORKS BMW M4 and brand notice](https://libertywalk.co.jp/bodykit/lb-works-bmw-m4/)
- **Distribution channels.** The project README excludes vehicle marks and
  third-party assets from the MIT grant unless expressly stated. Confirm
  that the rights in each finished asset cover APK redistribution and the
  hosting, display and forking rights required by public GitHub posting.
  Keep source-model restrictions and any asset-specific notices with the
  release records.
  [Project license scope](../README.md#license)
  · [GitHub Terms of Service §D.3–6](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#3-ownership-and-license-grants)

To close the audit, retain the BMW model acquisition record and applicable
license, the generation and export records and input licenses for the BMW
stills and arrival clip, and the original Rush reference with its rights
record. Document permission or another applicable legal basis for the
vehicle marks and kit depiction in the intended markets and channels.
Record the asset-specific distribution terms and any required credits before
the public APK release, and resolve the status of the copies already
available on GitHub.

## Asset Guidelines

- Prefer original or appropriately licensed assets.
- Record the origin of every externally sourced asset.
- Preserve transparency when required.
- Optimize file sizes for Android head units.
- Avoid distributing assets with unclear permissions.

## Khronos ToyCar — 3D Pipeline Test

- Source: KhronosGroup/glTF-Sample-Assets
- Model: ToyCar
- Format: GLB
- License: CC0-1.0 for the model assets
- Authors: Guido Odendahl and Eric Chadwick
- Usage: Experimental 3D loading and rendering validation
- Status: Development sample, not a Toyota Rush model

Source:
https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ToyCar

The upstream license excludes logos and trademarks.
Review assets before redistribution.

## Dashboard artwork

The dashboard uses four 1440 × 810 WebP scenes in
`src/features/dashboard/assets/scenes/`. The built-in OpenAI ImageGen tool
used a Toyota Rush reference for `showroom-dark.webp`. That image provided
the reference for `drive-dark.webp`.
Each dark scene then served as the input for its daylight counterpart,
`showroom-light.webp` or `drive-light.webp`. The images were compressed
with cwebp at quality 92.

Each image includes the car, contact shadow and reflections. Changing the
vehicle requires new artwork. The app renders the instrument panel, clock
and animated lane markings separately. The simulated road illustrates
motion only. Review vehicle details and rights before distribution.

The original dashboard icons in `src/features/dashboard/assets/icons/`
are 96 × 96 monochrome PNGs drawn from vector paths and tinted at runtime.

<details>
<summary>ImageGen prompts</summary>

### Showroom at dusk

```text
Compositing.
Produce a full bleed cinematic automotive photograph 16:9 landscape wallpaper.
Use the input image as exact vehicle reference.
A small pearl white 2014 Toyota Rush SUV with the spare wheel on the tailgate parked on an expansive, dark, polished reflecting salt flat at blue hour.
Rear three-quarter view facing left like reference, a slightly more side-on angle, red tail lights softly lit, sleek realistic clean silver wheels, Windows black, beautiful studio light and rich deep blue and silver reflections sculpting the white body.
Black empty license plate.
Firm contact shadows under wheels and a softly diffused inverted reflection down into the reflective dark ground.
HIGH PRIORITY very wide framing: car occupies ONLY the CENTER 43 percent of image width and 39 percent of height.
Roof at y=31%, tires at y=70%.
Do not fill frame with vehicle.
Plenty of negative space on ALL sides.
Dramatic minimal scenery: subtle tiny pinprick stars overhead in the deep dark midnight navy sky gradient, a few thin wisps of indigo cloud.
Intense luminous electric cobalt blue twilight with a narrow sliver of pale peach light behind distant layered dark volcanic mountain silhouettes on both far sides of horizon at 48% height.
A very thin bright horizontal line of reflected sky at the horizon.
Beautiful moody soft blue lavender glow bouncing off the floor.
Outer edges fade smoothly to dark navy.
Luxury automotive campaign, photorealistic, polished high end color grading, restrained and uncluttered.
No text, UI, type, road markings, other objects, people, no graphics, no frames, no platforms.
```

### Road at dusk

```text
Generate a matching cinematic driving view as a 16:9 widescreen automotive photo wallpaper.
Input image as exact vehicle and style reference.
Change to a symmetrical elevated rear chase camera directly centered behind the same small pearl white 2014 Toyota Rush SUV spare wheel on rear tailgate, now driving on an empty freeway at blue hour.
Car goes STRAIGHT away from camera, directly seen from rear and slightly above; slightly see top of its roof.
Car ONLY 15 percent of frame width, centered x=50%, center y=57%, tires at y=70%.
Light vapor glow from its red taillights with two narrow red reflections trailing on dark asphalt below car.
Use blank black plate.
Dramatic straight dark indigo asphalt road with silky motion blur, perspective vanishing point x=50%, y=42%.
A luminous continuous fine cool blue line of light along each far outside edge of wide road; middle asphalt has absolutely NO dashed lines or markings, just empty.
Faint speed streaks from the distant highway barriers.
Small distant city skyline with twinkling office lights at horizon, layered hills on sides.
Sky fades from deep dark starry navy at top to vivid indigo violet at horizon with thin strip of peach twilight over skyline.
All scenery besides car has restrained radial motion blur.
Dark outer corners, night.
Premium, cinematic, realistic, minimal, a sense of pure speed and freedom.
No dashboard, no graphics, no other vehicles, no text, no UI.
```

### Daylight variations

```text
Lighting/weather edit only.
Make this exact same cinematic automotive photograph a luminous, beautiful early morning day version.
Keep exact 16:9 framing, landscape, car position and size, body shape, camera, composition and reflections.
Preserve the small white 2014 Toyota Rush SUV with its spare tire and black plate exactly as in reference.
Change the lighting to soft morning, pale airy ice blue sky with thin peach wisps of clouds lit by golden sunlight from the right, soft powder blue mountains, subtle hints of warm sunlight on car, and lighter blue-grey ground.
Bright high key elegant automotive advertising campaign, pastel clean tones, crystal clear, great contrast on vehicle.
No added objects, no text, no UI, no sun disk, no road markings.
```

</details>

## Startup artwork

Replay the 4.24-second intro from Settings → Startup & Driving.

- `src/features/dashboard/assets/startup/rush-front.webp` is a 1280 × 720
  concept generated with the built-in OpenAI ImageGen tool using
  `scenes/showroom-dark.webp` as the vehicle reference. Front fascia details
  have not been verified against a specific trim. This is the source for the head-on view.
- `src/features/dashboard/assets/startup/showroom-mask.webp` is a hand-drawn
  silhouette mask exported as a 960 × 540 transparent WebP. The opening fits
  the Rush in both original showroom images. Check the alignment if the
  vehicle placement or image crop changes.

<details>
<summary>Front view ImageGen prompt</summary>

```text
Use the provided image as vehicle identity reference only.
Create a new full bleed 16:9 landscape automotive studio photograph for an OEM instrument cluster startup.
Same 2014 Indonesian Toyota Rush pearl white first generation F700 pre-2015 facelift, tall narrow body with roof rails, Toyota oval chrome badge, factory horizontal grille and large rounded trapezoid headlights of 2014 Rush, stock round fog lamps off, blank black license plate.
Change viewpoint to absolutely STRAIGHT ON FRONT VIEW, exactly centered, symmetric, front wheels straight.
In an entirely pitch black infinite studio.
Dramatic very low key photography where 85 percent of image is true pure black including all four edges, dark windshield, just a hint of very dark floor with restrained reflections directly at tires.
Body of the car in shadow dark metallic midnight blue silver from the cool lighting, subtle luminous thin ice blue rim lighting tracing the roof, mirrors, hood and outer edges.
Sharp sculpted chrome details, BOTH headlights illuminated in bright white with cool blue edges, realistic crisp lights with minimal bloom.
Do not add streaks or anamorphic flares, no visible light beams, these are added later.
Car occupying middle ~43 percent of frame width and ~70 percent of frame height.
Enough black space above and below car and to both sides.
Premium cinematic polished photoreal product photography.
Preserve authentic early generation Toyota Rush, not a current crossover.
No words, no typography, no UI, no background scenery, no people, no border.
```

</details>

### Turning sequence

`src/features/dashboard/assets/startup/rush-turn.webp` contains 66 exposures
in a 6 × 11 grid of 672 × 368 tiles. The decoded RGBA buffer takes about
62 MiB during the intro. Frame 33 is head-on with the wheels already steering left.
Incoming and outgoing frames have independent steering angles and roll.

The built-in OpenAI ImageGen tool generated a three-quarter reference
from the front view and recolored both views pearl white. An offline
renderer estimated the body geometry from matched points in these views.
It projected the tyre treads and rims separately, using different inside
and outside steering angles, and sampled motion across each exposure.
Geometry, steering and lighting are approximate. Playback uses the WebP
only. The native animation selects whole tiles and moves the lamps and
camera in sync with the body.

Times are defined in `scene/startupTiming.ts`. The car passes directly
through the head-on view at 2.25 s, accelerating into the left turn.
It clears the screen by 2.79 s. The light trail remains on black for at least 180 ms
before the showroom appears.

<details>
<summary>Pearl white edit prompt for both references</summary>

```text
Recolor precisely this image only. STRICTLY lock the geometry, camera, framing, pixel positions and scale of the vehicle. Only change the painted surfaces of the car from charcoal to bright, luminous pearl WHITE automotive paint including the hood, roof, doors, mirrors, bumper, spare wheel cover and pillars. Realistic satin cool blue reflections and beautiful sharp highlights on white lacquer. Keep existing dark chrome grille with emblem, dark trim, dark windshield, rims, headlights, tires, floor reflections and pitch black background exactly as-is. Keep details. Car must be white. Same wide 16:9 image. No new content or text.
```

</details>

<details>
<summary>Three-quarter reference prompt</summary>

```text
Automotive turntable shot for surface reference.
Match the input photo exactly, showing the same 2014 Indonesian Toyota Rush first generation with rear spare tire, roof rails, silver paint in moody blue light, trapezoid 2014 headlamps switched on, black license plate.
Change ONLY the camera azimuth to a front three-quarter view: nose facing LEFT of frame, front grille at left, show passenger doors and both wheels at RIGHT.
Angle 35 degrees from directly head-on.
Keep precisely the same low eye height at top of front grille so do not see top surface of roof, level camera, long lens.
Car whole, centered, surrounded by pure absolute solid black void studio on all four edges.
Preserve exact headlamp shape and body identity.
Dark cool shadows, blue edge light contour down along the visible side sill, front fender and wheel arches.
Side glass and windshield black.
Realistic metallic specular reflections on door handles, paint and stock rims.
No ground except contact shadow.
Headlights have small bright white light in projector lens only, absolutely no lens flare, no light streaks.
Professional monochromatic low-key studio car photo. 16:9.
No typography or interface.
```

</details>

## Showroom departure

The six WebP files in `src/features/dashboard/assets/departure/` are
transition layers derived from the approved showroom and driving scenes.
Each theme has its own set.

- `lake-*` and `asphalt-*` are 1152 × 648 background plates. Adjacent
  scenery fills the space hidden by the vehicle in the original artwork.
- `leave-*` holds 42 transparent 480 × 320 frames in six columns and
  seven rows. The offline composite uses separate 2D layers for the
  side, hatch, spare tyre, wheels, shadows and reflections. Intermediate
  viewpoints are approximate. The original scenes remain the endpoints.

The app prepares the active set after the intro and removes the temporary
layers on entry to Driving. The three decoded images require about 31 MiB
in RGBA. Android may keep the images in its cache. When changing the
artwork, check the tyre contact points and lamp alignment against the
1440 × 810 coordinates in `scene/DepartureScene.tsx`.

## BMW M4 F82 Liberty Walk

Runtime assets live in `src/features/dashboard/assets/vehicles/bmw-m4-f82/`
and are derived from the five original-resolution source PNGs retained
outside the shipped app bundle.

- **Primary 1440 × 810 scenes**: `showroom-dark.webp`, `showroom-light.webp`,
  `drive-dark.webp`, and `drive-light.webp` (encoded with `cwebp -q 92 -m 6 -sharp_yuv`).
  Day scenes are registered against their night masters with sub-pixel
  isotropic alignment (`showroom-light`: `dx=-0.64px, dy=-0.45px, scale=0.9989`;
  `drive-light`: `dx=+0.35px, dy=-0.46px, scale=1.0000`) prior to 16:9 crop
  and Lanczos resampling.
- **M3 framing**: The Showroom vehicle uses 87.5% of its M2 scale. The Driving
  vehicle uses 90%, with the bumper about 43 artwork pixels higher. The same
  full-bleed reframe is applied to each theme, unlit base, lighting overlay,
  reflection, and road-clean patch. The interior affine transforms in 1440 ×
  810 artwork pixels are `(0.875x + 90, 0.875y + 44)` for Showroom and
  `(0.90x + 72, 0.90y + 24)` for Driving. Outside the interior, a quadratic
  taper extends the scenery to the canvas edges. The affine output intervals
  are `x=245..1200, y=250..621` for Showroom and
  `x=263..1159, y=220..649` for Driving. Overlay bounds were cropped from the
  resulting alpha channels and recorded in the profile.
- **M4 framing**: The Showroom vehicle uses 94% of its M3 scale, anchored
  at artwork y=590. Driving uses 86%, anchored at the vehicle center
  (y=490) and shifted up by 16.875 artwork pixels (15 logical pixels at
  1280 × 720). Both scenes scale around x=720. The additional interior transforms in artwork pixels are
  `(0.94x + 43.2, 0.94y + 35.4)` for Showroom and
  `(0.86x + 100.8, 0.86y + 51.725)` for Driving. The affine output
  intervals are x=225..1210, y=230..675 and x=210..1230, y=205..680,
  respectively. The M3 edge taper keeps the background full bleed. The
  same transform applies to both themes and all registered layers. The
  reframe uses the M3 pre-encoding images.
- **Lighting overlays**:
  - The earlier Showroom fade artwork is retained for reference. It consists
    of `showroom-dark-lights-off.webp`, the three `lighting-showroom-dark-*.webp`
    overlays, and `lighting-showroom-light-drl.webp`. The production vehicle
    registry uses the cinematic and idle masters for Showroom lighting.
  - Night Driving: `lighting-drive-dark-taillights.webp` and
    `lighting-drive-dark-ground.webp` on shared channel `rear-running`.
  - The lit master supplies the OEM-clean idle Showroom and the fallback
    for both Showroom loops, including the steady Angel Eyes at night.
- **Idle Showroom lighting loops (Phase 5 Milestone 5.2)**:
  - `android/app/src/main/res/raw/bmw_showroom_night_loop.mp4` (`3,906.9 KiB` /
    `4,000,630` bytes) and `android/app/src/main/res/raw/bmw_showroom_day_loop.mp4`
    (`5,211.9 KiB` / `5,337,014` bytes) are widget-free, scrim-free `1280 × 720`
    H.264 Main@L4.0 (`yuv420p`, `bt709`, `30/1` fps, `720` frames, `24.000 s`
    seamless loop, no audio stream, `-movflags +faststart`, packaged uncompressed
    `Stored` in the APK for direct `RawResourceDataSource` streaming). Combined
    APK footprint delta is `8.91 MiB`.
  - **Night (`bmw_showroom_night_loop.mp4`)** reproduces the owner-approved
    **Variant H Ultimate** baseline verbatim from `showroom-dark.webp`, the
    pixel-locked 8-angle Light-Stage relighting basis (`night-h-optical-basis.npz`),
    and the registered high-beam optical projection basis
    (`night-h-ultimate-highbeam.npz`), including sequential RGB Angel Eyes,
    white resting intervals, independent 180/220/180 ms main-projector
    double-flash with wet-asphalt projection, and spatially propagating
    underglow.
  - **Day (`bmw_showroom_day_loop.mp4`)** reproduces the owner-approved
    **Signature Master** baseline verbatim from `showroom-light.webp`, the
    3-plate pixel-locked photographic daylight relighting basis (`D1`, `D2a`,
    `D2b` in `day-showroom-master-basis.npz`), curved glass sky/cloud
    reflections with stationary cabin interior, sequential daylight-calibrated
    RGB Angel Eyes, daylight underglow, and the independent 180/220/180 ms
    main-projector double-flash.
  - **Reproducibility & provenance**: Regenerate both loops from the approved
    source masters and optical basis assets using
    [export_bmw_showroom_loops.py](../tools/export_bmw_showroom_loops.py).
    Source optical `.npz` bases and offline evaluation previews remain outside
    the APK under `docs/previews/phase-5-milestone-5-realistic/`. At runtime,
    `TonsuShowroomLighting` (`ShowroomLightingManager.kt` +
    `ShowroomLoopPolicy.kt`) decodes only the active theme's raw resource via
    Media3 `ExoPlayer` onto a `TextureView` beneath live React Native dashboard
    widgets, with zero audio focus usage and immediate fallback to static
    `showroom-dark.webp` / `showroom-light.webp` on failure or when disabled.
- **Cinematic startup (Phase 5 Milestones 6.2.6 V8 and 6.2.7)**:
  - Android packages `bmw_startup_night_on.mp4`, `bmw_startup_night_off.mp4`,
    `bmw_startup_day_on.mp4`, and `bmw_startup_day_off.mp4` in `res/raw`.
    Each owner-approved master contains 597 frames at 60 fps and 1280 × 720
    in silent H.264 Main. Together they occupy 20,836,238 bytes (19.87 MiB).
  - The offline studio shots use Blender Cycles with adapted BMW bodywork,
    lighting, and animation. The Showroom arrival composites Omni clip
    frames with the registered Day/Night artwork and loop masters. See the
    [distribution audit](#v100-beta7-distribution-audit) for the model and
    clip provenance. The local V8 and 6.2.7 preview directories
    contain the renderer and compositor scripts, handoff comparisons,
    and `m627_metrics.json`.
  - Runtime asset selection, verification, and the remaining physical
    checks are recorded in [BMW cinematic startup verification](verification/bmw-cinematic-startup.md).
- **Driving road motion**:
  - The M3 vanishing point `(718.56, 264.93)` becomes `(718.76, 279.56)`
    after the M4 reframe. The divider slopes remain
    `dx/dy ≈ -1.151` (left, `49.0°`) and `+1.179` (right, `49.7°`).
    The center markings end at the roof. The native renderer clips the
    remaining lanes against the tapered vehicle silhouette.
  - Transparent dash-removal patches `drive-dark-road-clean-patch.webp` and
    `drive-light-road-clean-patch.webp` share artwork bounds
    `x=347, y=278, width=759, height=313`. They appear with the calibrated
    painted markings after loading. The baked lanes remain visible if
    motion is reduced or the patch or calibrated renderer is unavailable.
- **Branding and distribution**: Dashboard UI uses text-only branding (`BMW M4`).
  See [vehicle branding and release evidence](#vehicle-branding-and-release-evidence)
  for the badges depicted in the artwork and the open clearance items.
