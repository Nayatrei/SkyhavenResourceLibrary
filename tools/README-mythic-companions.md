# Mythic companion review publication

This extends Skyhaven's static publication flow for the explicitly approved thirty Companions V01/SQ identities. It does not use or promote the Factory final feed.

```powershell
py -3 -B tools/publish_mythic_companions.py --handoff "K:/codex/Teams/Character/04-records/uncharted-mythic-pets-20261226/Handoff" --site . --scratch "K:/codex/Teams/Data/03-build/skyhaven-mythic-pets-20261226/scratch" --blender "H:/SteamLibrary/steamapps/common/Blender/blender.exe"
npm test
```

Run one conversion job at a time. The publisher validates both selected Order.json rosters, pinned concepts, currentMotion, Stage-Review.json and exact input hashes. It imports each selected FBX into a fresh background Blender process capped at four threads, builds PBR materials from its four selected maps, and exports a self-contained GLB. Public metadata contains separate FBX source and web GLB hashes. Raw FBX, BLEND, local file references, rejected alternatives and billing records are excluded.

The GLB gate requires the same clip names and skin joint count as the selected review. It rejects external resources and private paths. These checks establish export structure, not appearance, gameplay or final acceptance. The source's bind review, motion review, observations and exact video remain separate from web playback.

The resulting data/mythic-companions.json feeds the existing companions category. Repeating this command refreshes the same production keys and card IDs, reusing conversions only when FBX, map and exporter hashes match. Subsequent authorized stage inputs update these records without adding duplicate pets. Six concept-only records have no model variant until a selected motion and matching review are supplied. Use the ordinary PR, checks, main and Pages procedure; verify the actual deployed file hashes and representative rendering after publication.
