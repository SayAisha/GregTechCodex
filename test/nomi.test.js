import assert from "node:assert/strict";
import { before, describe, test } from "node:test";

import NomiAdapter from "../lib/nomi/NomiAdapter.js";
import NomiConfig from "../lib/nomi/NomiConfig.js";
import NomiData from "../lib/nomi/NomiData.js";
import OreNames from "../lib/nomi/OreNames.js";

describe("OreNames", () => {
    const names = new OreNames(["ingot", "ingotHot", "dust", "dustSmall", "ore", "oreNetherrack"]);

    test("splits an ore dictionary name at its longest prefix", () => {
        assert.deepEqual(names.parse("ingotHotTitanium"), { prefix: "ingotHot", material: "Titanium" });
        assert.deepEqual(names.parse("dustSmallStainlessSteel"), { prefix: "dustSmall", material: "StainlessSteel" });
        assert.deepEqual(names.parse("oreNetherrackCopper"), { prefix: "oreNetherrack", material: "Copper" });
        assert.deepEqual(names.parse("ingotOsmiridium8020"), { prefix: "ingot", material: "Osmiridium8020" });
    });

    test("ignores names that aren't a prefix and a material", () => {
        assert.equal(names.parse("ingotsomething"), null);
        assert.equal(names.parse("stone"), null);
    });

    test("names materials in words, snake case and camel case", () => {
        assert.equal(OreNames.displayName("StainlessSteel"), "Stainless Steel");
        assert.equal(OreNames.snakeName("StainlessSteel"), "stainless_steel");
        assert.equal(OreNames.camelName("dust_small"), "dustSmall");
    });
});

describe("NomiAdapter on the normal mode data.bin", () => {
    const config = NomiConfig.load();

    let data, pack;

    const item = id => pack.items.find(entry => entry.id === id),
        recipeOf = predicate => pack.recipes.find(predicate);

    before(() => {
        data = NomiData.load(config.file("dataFile", "normal"));
        pack = new NomiAdapter(config.pack).adapt(data, "normal");
    });

    test("tags the pack with the mode and the data's hash", () => {
        assert.match(pack.tag, /^nomi-normal-[0-9a-f]{10}$/);
        assert.equal(pack.mode, "normal");
    });

    test("uses data.bin recipe indexes as recipe ids and leaves out machines the pack doesn't have", () => {
        const adapter = new NomiAdapter(config.pack),
            excluded = adapter.excludedRecipes(data);

        const names = new Set(
            excluded.map(idx => `${data.recipes[idx].recipeType.name} ${data.recipes[idx].id.split(":")[1]}`)
        );

        assert.equal(pack.recipes.find(recipe => recipe.id === "0").machine, data.recipes[0].recipeType.name);
        assert.deepEqual([...names].sort(), ["Alloy Smelter eio_alloy", "Sag Mill eio_sag"]);
        assert.equal(
            pack.recipes.some(recipe => excluded.includes(Number(recipe.id))),
            false
        );
        assert.equal(pack.recipes.length, data.recipes.length - excluded.length);
    });

    test("names categories after the recipe map", () => {
        const adapter = new NomiAdapter(config.pack);

        assert.equal(adapter.categoryOf("r:gt:electric_blast_furnace:15866"), "gt:electric_blast_furnace");
        assert.equal(adapter.categoryOf("r:craft:minecraft:yellow_wool"), "craft");
        assert.equal(adapter.categoryOf("r:furnace:0"), "furnace");
    });

    test("turns programmed circuits into the recipe's circuit", () => {
        const air = pack.recipes.filter(recipe => recipe.machine === "Gas Collector").map(recipe => recipe.circuit);

        assert.deepEqual(air.sort(), [1, 2, 3, 4]);
        assert.ok(
            pack.recipes.every(recipe => recipe.inputs.every(line => !line.ref.startsWith(config.pack.circuitItem)))
        );
    });

    test("marks molds and crafting tools as not consumed", () => {
        const solidify = recipeOf(recipe => recipe.machine === "Fluid Solidifier" && recipe.inputs.length === 2),
            mortar = recipeOf(recipe => recipe.inputs.some(line => line.ref === "o:toolMortar"));

        assert.deepEqual(
            solidify.inputs.map(line => line.consumed),
            [false, true]
        );
        assert.equal(mortar.inputs.find(line => line.ref === "o:toolMortar").consumed, false);
    });

    test("reads EU/t, duration and coil heat from the machine data", () => {
        const ebf = recipeOf(recipe => recipe.machine === "Blast Furnace");

        assert.ok(ebf.eut > 0 && ebf.duration > 0 && ebf.heat > 0);
        assert.equal(recipeOf(recipe => recipe.machine === "Crafting").eut, 0);
    });

    test("finds prefixes and materials from ore dictionaries and meta item registry names", () => {
        assert.deepEqual(
            [item("i:gregtech:meta_ingot:324").prefix, item("i:gregtech:meta_ingot:324").material],
            ["ingot", "Steel"]
        );
        assert.deepEqual(
            [item("i:gregtech:meta_ingot_hot:113").prefix, item("i:gregtech:meta_ingot_hot:113").material],
            ["ingotHot", "Titanium"]
        );
        assert.equal(item("f:gregtech:steel").material, "Steel");
        assert.equal(item("i:nomilabs:tieroneship:0").material, null);
    });

    test("names materials after their basic forms", () => {
        const plastic = pack.materials.find(material => material.id === "Plastic");
        assert.equal(plastic.name, "Polyethylene (PE)");
    });

    test("strips the name markup the site renders", () => {
        assert.ok(pack.items.every(entry => !entry.name.includes("<")));
    });
});
