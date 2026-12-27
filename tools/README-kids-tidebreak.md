# Kids Tidebreak stage publication

Use the existing library cards, stage inspector, variant selector, art grid and embedded animation viewer. The separate game scope opens `?scope=kids-tidebreak#characters`; each card keeps `kids-tidebreak:<source ID>` and `KidsTidebreak/<source ID>` across later stages. The twenty people and two independent units are one approved game collection in the character-resource list. Unit roles remain Horse/Chariot, with static independent previews and a shared drive preview.

Run the publisher with the approved input's exact SHA:

```
py -3 -B tools/publish_kids_tidebreak.py --source "<approved source root>" --site . --expected-sha "<Stage-Input.json SHA256>"
```

The input is `Production/Publication/Stage-Input.json`. Every descriptor uses `{file,sha256,bytes}` with a relative path inside that root. The publisher checks the entire selection before publishing metadata. It reuses the existing GLB metadata sanitizer, preserves embedded binary geometry/textures/skin/motion, and separates original GLB SHA from the derived web SHA. Files are content addressed; existing published URLs are retained. Repeating unchanged inputs produces identical cards and catalog SHA. Use the normal tests, PR, main, Pages and live verification flow. This command is the stage publication entry point; it does not start a watcher or alter game/Factory sources.

For later reviewed person results, add `people[].deliveries[]` to the same input, leaving the person IDs, `art` and current `sd` entries intact. Each delivery requires `version` (`V01` form), `quality` (`SD`, `SQ` or `HQ`), `stage` (`shape`, `pbr` or `motion`), `reviewStatus: "approved-for-review-publication"` and a `glb` descriptor. Optional `maps` descriptors, `video` descriptor and a public `note` appear in that stage. Shape/PBR models must be static; motion models must contain a skin and embedded clips. Include earlier approved deliveries in the input to keep them selectable. The latest delivery becomes the default preview on the same card; no new character card is created. Recalculate and explicitly pass the newly approved input SHA. A hold, working file, folder discovery or final-game claim does not authorize publication.

The current input authorizes only drive v002 with its seven named segments and30fps comparison movie. General B/C, rejected concepts, previous double-yoke assemblies, working BLEND, private paths and unapproved game-final claims are outside this input. `Production/Publication/Skyhaven-Routes.json` is the fixed route/field handoff to production; it is metadata and does not change source assets.

Only the two drive variants set `previewCamera: "follow-root"`. Their oblique presentation camera follows the first skin's root bone displacement, including timeline seeks and loop restarts, while preserving manual orbit offsets and every model/animation transform. Static previews and other games keep their existing camera. The stage preview button scrolls the loaded viewer into view. Kids status text reports its own stage/catalog state, independently of unrelated Factory feeds.

Future person motion uses the existing `unknown` rig state and an explicit human-motion/Humanoid-unverified note. Being a person does not establish Humanoid compatibility. It is never classified as Creature; the horse/chariot drive retains Creature. Current twenty people remain artwork-only. Humanoid promotion requires the normal separate rig verification, outside this stage publisher.
