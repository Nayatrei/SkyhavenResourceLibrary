# Mythic companion review publication

This extends Skyhaven's static publication flow for the explicitly approved thirty Companions V01/SQ identities. It does not use or promote the Factory final feed.

```powershell
py -3 -B tools/publish_mythic_companions.py --handoff "<approved-handoff>" --site . --scratch "<isolated-build-scratch>" --blender "<blender-executable>"
npm test
```

For an approved 05A–E motion update, append `--motion-stage "<approved-stage.json>" --motion-matrix "<approved-Production-Matrix.json>"`. Both inputs are required together. The publisher resolves each delivery's maps from its SHA-verified verification record, checks the same identity, production key, exact reviewed clip set, joint count and selected file hashes, then updates that card's motion stage. The v002 combat delivery retains the original seven clips and adds Attack, Stomp, HitHeavy and Gallop; its eleven clips must match the verified input, without accepting duplicates or silently truncating the set. Other motion cards and the concept-only hold retain their existing identities and media. The catalog records the two input hashes independently of the source FBX and derived web GLB hashes.

Run one conversion job at a time. The publisher validates both selected Order.json rosters, pinned concepts, currentMotion, Stage-Review.json and exact input hashes. It imports each selected FBX into a fresh background Blender process capped at four threads, builds PBR materials from its four selected maps, and exports a self-contained GLB. Public metadata contains separate FBX source and web GLB hashes. Raw FBX, BLEND, local file references, rejected alternatives and billing records are excluded.

The GLB gate requires the same clip names and skin joint count as the selected review. It rejects external resources and private paths. These checks establish export structure, not appearance, gameplay or final acceptance. The source's bind review, motion review, observations and exact video remain separate from web playback.

Static PBR web copies remove optional names, extras and generator metadata, including remote generation identifiers. Their geometry and texture binary chunks are preserved byte for byte. The original GLB hash and web-copy hash are recorded separately; source files remain unchanged. Identifier-bearing intermediate public copies must not remain in the active site.

The resulting data/mythic-companions.json feeds the existing companions category. Repeating this command refreshes the same production keys and card IDs. Published web models can be reused after matching source FBX, selected maps, public file hash, skin joints and clip names. Unpublished conversions use the exporter/input stamp in isolated scratch. Subsequent authorized stage inputs update these records without adding duplicate pets. Stage-05-PBR.json supplies the five explicitly selected static GLBs and maps; these must have neither skins nor animations and do not acquire a video or FBX claim. A selected motion and its matching review take priority over the earlier static stage for the same key. Remaining concept-only records have no model variant. Use the ordinary PR, checks, main and Pages procedure; verify the actual deployed file hashes and representative rendering after publication.

For the authorized baseline 24-pet v003 update, repeat the paired motion-stage/motion-matrix arguments: first retain the five-pet v002 pair, then provide the baseline 24-pet pair. Each pair must cover a complete group and groups cannot overlap. Verified clip records may use name or state. No concept-only hold can enter the baseline motion group. All input hashes are retained in the catalog.

For the approved 29-pet v004 sprite-motion update, supply its single paired stage and matrix covering the baseline 24 plus 05A–E. This complete union updates the same cards and retains all 251 reviewed clips. The 11D concept hold remains excluded. Videos compare motion artwork, previous motion and current motion from left to right. Keep previously published media so existing version URLs remain usable.
