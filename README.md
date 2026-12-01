# NomiCodex

An unofficial recipe browser for [Nomifactory CEu](https://github.com/Nomi-CEu/Nomi-CEu), normal and expert mode.

## Features

- Search every item and fluid that takes part in a recipe, from the header or with `/`
- Item pages list what makes an item and what uses it; recipes that make it follow the
  ranking in `public/data-<mode>/ranking.json` (main routes first), falling back to data order
  when the file is missing. The first recipes show as cards, the rest as compact rows that
  open into cards, with a machine filter
- Recipe cards in the style of the machine's JEI page: inputs and outputs with icons, stack
  sizes, fluid amounts, chances and not-consumed inputs, plus EU/t, voltage tier, duration,
  total EU, coil heat, cleanroom and the other recipe properties
- In-game tooltips; point at a slot and press `R` for its recipes or `U` for its uses
- Overclock calculator (ported from the `oceu` Leveret tag), filled in from any recipe card
- Light and dark themes, phone layout
- Links: `?item=<id>[&uses=1]`, `?q=<search>`, and `?card=<recipe index>[&theme=light]`, the
  single card page the Discord card renderer screenshots; add `&mode=expert` for expert mode

The site lives in `public/`, which Vercel serves at its root. The root `index.html` forwards
GitHub Pages visitors there and keeps the query string.

## Recipe API

El Levert's `%rp` uses these routes on `https://nomi-codex.vercel.app`.

| Route                                                           | Answer                                                                         |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `/api/search?q=steel%20ingot&mode=normal\|expert[&uses=1]`      | the item, its ranked recipes (or uses) and other matching items                |
| `/api/shot?item=<id>&mode=&r=<n>&format=json[&theme=light]`     | renders recipe `n` of the item and answers with the card's URL once it's ready |
| `/api/shot?item=<id>&view=uses&type=&out=&eu=&dur=&format=json` | the same for a use, matched by machine, output, EU/t and duration              |
| `/api/shot?card=<recipe index>&mode=&release=<tag>`             | the card PNG; it never changes for a release, so the CDN keeps it              |

A search resolves the query as an item ID, an exact name, a material name or abbreviation
(`polyethylene`, `pe`, `steel`), or a typo-tolerant match that also understands plurals, number
words (`micro miner tier one`), names typed without spaces (`microminer`) and initials (`pcb`).
A trailing machine name or alias filters the recipes (`steel ingot ebf`, `lcr`, `arc`,
`macerator`). When the item has no recipe in that machine but the item its main route starts from
does, the answer shows that step instead and sets `hotChain`: `titanium ingot ebf` lists the EBF
recipes of the hot ingot, each carrying `itemId`/`itemName` of the hot ingot.

Cards are screenshots of the site's single-card page (`/?card=<recipe index>&mode=`, element
`#card`, ready when `body[data-ready="1"]`) in one headless Chrome per function instance.

Run the API and the site locally with `npm start` (http://localhost:8799/). Cards then render from
the local site with a local Chrome:
`CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm start`.

## Recipe ranking

```sh
npm run index      # build search-data/<mode>.json.gz, public/data-<mode>/ranking.json and the report
npm run golden     # check golden/nomi.json and the recycling-first audit
npm test
```

`build-index.mjs` reads `public/data-<mode>/data.bin` (the file the site shows, so recipe indexes
match its cards) and writes, per mode:

- `search-data/<mode>.json.gz`: the index `/api/search` and `/api/shot` serve (committed)
- `public/data-<mode>/ranking.json`: `{ release, hidden, items: { <goods id>: [[recipe index, variant index, ...], ...] } }`.
  `hidden` lists the recipes of machines the pack doesn't have (`excludedCategories` in `config/nomi.json`:
  EnderIO's Sag Mill and Alloy Smelter), which search and the site leave out. `items` holds
  each item's ranked lines in the order `/api/search` lists them, the line's recipe first and the
  near-identical recipes folded into it after it, for the site (committed). Lines `/api/search`
  borrows from the material's entry form aren't the item's recipes and stay out.
- `search-data/<mode>.report.json`: unreached items, closed loops, recycling counts per machine,
  roles, machines by backwardness, biggest recipe families and material entry forms (not committed)

Rebuild and commit both after replacing a `data.bin`. All settings are in `config/nomi.json`.

### How recipes are ranked

The engine lives in `lib/engine` and knows nothing about Nomi; `lib/nomi` turns `data.bin` into
its input.

1. **Pack format.** `NomiAdapter` turns the data into
   `{ tag, mode, items, groups, recipes, unobtainable, materials }`: - `unobtainable`: items only excluded machines make; they never count as raw. - `items`: `{ id, kind: "item" | "fluid", name, material, prefix }`. Ore dictionary names give
   prefix and material (`ingotHotTitanium`: `ingotHot` of `Titanium`, prefixes from
   `pack.prefixes`); meta items without one take the prefix from their registry name and the
   material from items of the same mod and damage; fluids take the material their registry name
   spells. Materials are named after the words their basic forms share
   (`Polyethylene (PE) Pulp`, `... Bar`: `Polyethylene (PE)`). - `groups`: ore dictionaries, `{ id, name, members }`. - `recipes`: `{ id, category, machine, eut, duration, heat, cleanroom, circuit, scripted,
inputs: [{ ref, amount, consumed }], outputs: [{ ref, amount, chance }] }`. `id` is the
   `data.bin` recipe index; `category` is the recipe map (`gt:macerator`, `craft`, `furnace`).
   Programmed circuits become `circuit`; molds, data models and crafting tools (`pack.tools`)
   aren't consumed. `pack.excludedCategories` drops machines the pack doesn't have (Sag Mill).
2. **Graph.** Recipes are AND nodes, items, fluids and ore dictionaries OR nodes. Repeated lines
   merge, items on both sides cancel out, and not-consumed inputs gate a recipe without cost.
3. **Recycling.** `recycling.structural` finds GTCEu recycling inside the normal Macerator, Arc
   Furnace and Extractor maps: one consumed item that isn't a basic form, giving back only certain
   (unchanced) basic forms or material fluids. A machine hull ground into dusts recycles; grinding
   an ingot is a form conversion and ore processing has chanced outputs. `recycling.categories`
   marks whole categories instead, and `energyCategories` marks generators.
4. **Sources.** `sourceCategories` are recipes that bring resources in: Micro Miner missions,
   Actualization, the Rock Breaker, the Gas Collector and DML simulations. Their outputs are always
   `make` (never byproduct or decomposition, even when chanced or when the miner holds the metal),
   and a not-consumed input they also output (a rock breaker's cobblestone) doesn't cancel it.
5. **Splits.** What a material is made of comes from the recipes that create it: a production
   recipe giving only certain basic forms or fluids of one material, from inputs of other
   materials (Black Steel's mixer takes Steel). A recipe that takes such a material apart into
   several, giving back an ingredient (centrifuging Red Steel into Steel and Black Steel), is a
   split: it isn't production and its ingredients come out as `decompose`. Minerals nothing
   creates (Tetrahedrite) have no ingredients, so electrolysing them stays production.
6. **Tiers.** Steps from raw resources. Raw is `raw.seeds` (water, lava, cobblestone, Nomicoins)
   plus every item nothing makes, except:
    - prefixes in `raw.excludedPrefixStarts`: ores and their processing stages can't be mined in a
      void world, so they only count once something makes them, which for most ores is a Micro
      Miner;
    - stand-ins: another mod's copy of an item that is made (same name, or same prefix of the same
      material), or an item's plain entry next to its made NBT variants. A stand-in settles
      together with the item it copies instead of being free (EnderIO's Electrical Steel Ingot no
      longer makes Electrical Steel tier 0).

    Then:
    1. production recipes;
    2. closed loops: a loop starts from a production recipe that needs only settled inputs and the
       loop itself, taking the loop items that recipe needs as given (micro miners and the metals
       they're built from, farmed wheat). Loops nothing else feeds start first; recycling, splits
       and form conversions never start one, since they can't make a material;
    3. recycling, energy and split recipes for whatever is still unreached, then loops again.

7. **Roles, score, buckets, material forms.** Each recipe gets a role for each item it makes:
   `make`, `reshape`, `byproduct`, `decompose`, `recycle` or `fuel`. A score (main route, tier
   gained, shape rarity, machine backwardness, cost) orders them into main routes, alternatives and
   recovery, and near-identical recipes fold into variants. A material name opens the material's
   earliest really produced form, and items only made by recycling show that form's main route
   first. An ingot whose route cools a hot ingot of the same material (`precursorPrefixes`:
   `ingotHot`) shows the hot ingot's EBF recipes first, then the cooling step, so `signalum ingot`
   opens on the EBF; ingots made directly, like Red Alloy in the alloy smelter, are unaffected.
   `overrides` pins a recipe.

`golden/nomi.json` lists queries with their expected first recipe (`topMachines`, `topInputs`,
`top`, `notTopRoles`, `notTopMachines`, `hotChain`, optional `mode`). Cases marked `"confirmed": true` and any item
that lists recycling first while it has a production recipe fail `npm run golden`.

## Credits

GregTechCodex uses data and tools from these projects.

- **[NomiFactory CEu](https://github.com/Nomi-CEu/Nomi-CEu)** - the modpack this browses.
  All items, recipes and content belong to its team and the mod authors.
- **[GTNH Calculator](https://github.com/ShadowTheAge/gtnh)** by ShadowTheAge - the site's
  codebase, data format and NEI-style interface were adapted from this project.
- **[susy-factory-flow](https://github.com/SymmetricDevs/susy-factory-flow)** by
  SymmetricDevs - the in game icon rendering pipeline used to capture every item texture.

## Disclaimer

Unofficial, fan made tool. Not affiliated with, endorsed by, or sponsored by the
NomiFactory CEu team, GTCEu, or any mod authors. Minecraft, NomiFactory CEu, and all
mods, items, names, and textures are the property of their respective owners. All rights
belong to their owners.
