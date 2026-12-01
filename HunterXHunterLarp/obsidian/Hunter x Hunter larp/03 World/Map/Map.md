# Known world map (generated approximation)

![[map.svg]]

This map is a generated approximation. It is not canon terrain: the coastlines come from a seeded procedural base, and the place pins are placeholder positions derived from the relative descriptions in the guide, not measured locations.

- Base seed: `hxh-49`, land setting 650 permille, sheet width 10000 km, no generated settlements.
- Fit score: 813 of 1000 (land pins on land 20 of 23, island pins on their own landmass 0 of 3, near pairs close together 10 of 11).
- Pins that fell in water on this base and so are listed but not placed on land: Greed Island, Karsa Deep, Whale Island. They are drawn as dashed markers.
- Regenerate with `node scripts/world-map-campaign.mjs <pins file> <output folder>` from `apps/web`. The same pins file always gives the same SVG.
- Pins source: `hxh-map-pins.json` in this folder. Details: `map-descriptor.json`.
