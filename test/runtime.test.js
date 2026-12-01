import assert from "node:assert/strict";
import { describe, test } from "node:test";

import miniPack from "./fixtures/miniPack.js";

import IndexBuilder from "../lib/engine/index/IndexBuilder.js";
import ItemResolver from "../lib/engine/runtime/ItemResolver.js";
import RecipeIndex from "../lib/engine/runtime/RecipeIndex.js";
import WorkerResponses from "../lib/engine/runtime/WorkerResponses.js";
import RankingExport from "../lib/nomi/RankingExport.js";

const built = new IndexBuilder(miniPack.options).build(miniPack.pack);

const index = new RecipeIndex(JSON.parse(JSON.stringify(built.index))),
    responses = new WorkerResponses(index, new ItemResolver(index));

const recipeId = id => index.recipes.findIndex(recipe => recipe.id === id);

describe("IndexBuilder", () => {
    test("writes a report with the build diagnostics", () => {
        const report = built.report;

        assert.equal(report.recipes.total, miniPack.pack.recipes.length);
        assert.equal(report.recipes.source, 3);
        assert.equal(report.recipes.energy, 1);
        assert.deepEqual(report.recipes.recyclingByMachine, { Pulverization: 3, "Arc Furnace": 2, Extractor: 1 });
        assert.ok(report.items.unreachable.some(label => label.includes("i:gold_ore")));
        assert.ok(report.items.closedLoop.some(label => label.includes("i:sugar")));
        assert.ok(report.loops.count > 0);
        assert.equal(report.notConsumed.lines, 5);
        assert.equal(report.notConsumed.circuits, 2);
    });
});

describe("WorkerResponses", () => {
    test("answers a search in the recipe worker format", () => {
        const out = responses.search("steel ingot");

        assert.deepEqual(out.item, {
            id: "i:steel_ingot",
            name: "Steel Ingot",
            tier: 2,
            types: ["Primitive Blast Furnace", "Blast Furnace", "Compressor", "Arc Furnace"]
        });
        assert.equal(out.mode, "normal");
        assert.equal(out.release, "mini-1");
        assert.equal(out.machineFilter, null);
        assert.equal(out.hotChain, false);

        const [first] = out.recipes;
        assert.equal(first.idx, 0);
        assert.equal(first.id, "pbf_coal");
        assert.equal(first.type, "Primitive Blast Furnace");
        assert.equal(first.tier, "ULV");
        assert.equal(first.ins, "Iron Ingot, Coal");
        assert.equal(first.outs, "Steel Ingot");
        assert.equal(first.role, "make");
        assert.equal(first.bucket, "main");
        assert.deepEqual(first.variants, [
            { id: "pbf_coal_slow", type: "Primitive Blast Furnace", ins: "Iron Ingot, 2x Coal" }
        ]);
        assert.deepEqual(Object.keys(first.features), index.featureKeys);
        assert.equal(out.recipes.at(-1).role, "recycle");
    });

    test("describes fluids, tools, circuits and chances", () => {
        assert.equal(responses.search("oxygen gas").recipes[0].ins, "Graphite Electrode (not consumed), 1000 mB Water");
        assert.equal(responses.search("nickel dust").recipes[0].outs, "Nickel Dust (10%)");
        assert.equal(responses.search("steel gear").recipes[0].ins, "4x Steel Ingot, Programmed Circuit (4)");
        assert.equal(responses.search("cobblestone").recipes[0].ins, "Cobblestone (not consumed)");
    });

    test("filters by a machine named after the item and keeps recipe numbers", () => {
        const out = responses.search("steel ingot ebf");

        assert.equal(out.machineFilter, "blast furnace");
        assert.deepEqual(
            out.recipes.map(recipe => recipe.type),
            ["Blast Furnace"]
        );
        assert.equal(responses.findRecipe("i:steel_ingot", out.recipes[0].idx + 1), recipeId("ebf_dust"));
        assert.equal(responses.search("steel ingot arc furnace").machineFilter, "arc furnace");
    });

    test("shows the hot ingot's blast furnace step when the ingot is only cooled", () => {
        const out = responses.search("titanium ingot ebf");

        assert.equal(out.item.id, "i:titanium_ingot");
        assert.equal(out.hotChain, true);
        assert.deepEqual(
            out.recipes.map(recipe => [recipe.type, recipe.itemId, recipe.itemName, recipe.idx]),
            [["Blast Furnace", "i:hot_titanium_ingot", "Hot Titanium Ingot", 0]]
        );
        assert.equal(responses.findRecipe(out.recipes[0].itemId, out.recipes[0].idx + 1), recipeId("titanium_ebf"));
    });

    test("opens a hot-ingot metal on its blast furnace step, then the cooling step", () => {
        const out = responses.search("titanium ingot");

        assert.equal(out.hotChain, false);
        assert.deepEqual(
            out.recipes.slice(0, 2).map(recipe => [recipe.type, recipe.itemId ?? null]),
            [
                ["Blast Furnace", "i:hot_titanium_ingot"],
                ["Vacuum Freezer", null]
            ]
        );
    });

    test("lists alternatives that have the asked machine", () => {
        const out = responses.search("steel ebf");

        assert.ok(out.alternatives.every(alternative => typeof alternative.hasMachine === "boolean"));
    });

    test("finds items despite typos, plurals, missing spaces and number words", () => {
        assert.equal(responses.search("stel ingot").item.id, "i:steel_ingot");
        assert.equal(responses.search("steel ingots").item.id, "i:steel_ingot");
        assert.equal(responses.search("blak steel").item.id, "i:black_steel_dust");
        assert.equal(responses.search("micro miner tier one").item.id, "i:miner");
        assert.equal(responses.search("microminer 1").item.id, "i:miner");
        assert.equal(responses.search("i:coal").item.name, "Coal");
    });

    test("uses configured name and query aliases", () => {
        assert.equal(responses.search("steel miner").item.id, "i:miner");
        assert.equal(responses.search("steel pulp").item.id, "i:steel_dust");
    });

    test("sends a material name or abbreviation to the form the material is first made in", () => {
        assert.equal(responses.search("polyethylene").item.id, "i:plastic_dust");
        assert.equal(responses.search("PE").item.id, "i:plastic_dust");
        assert.equal(responses.search("steel").item.id, "i:steel_ingot");
    });

    test("shows the real production step first for items only made by recycling", () => {
        const [first, second] = responses.search("liquid polyethylene (pe)").recipes;

        assert.equal(first.itemId, "i:plastic_dust");
        assert.equal(first.itemName, "Polyethylene (PE) Pulp");
        assert.equal(first.type, "Polymerization Tank");
        assert.equal(second.role, "recycle");
        assert.equal(index.recipes[responses.findRecipe(first.itemId, first.idx + 1)].id, "polymerize");
    });

    test("reports items it can't find with the closest names", () => {
        const out = responses.search("zzz gearr");

        assert.equal(out.error, WorkerResponses.notFoundError);
        assert.equal(out.alternatives[0].name, "Steel Gear");
    });

    test("lists uses with production first and recycling last", () => {
        const uses = responses.search("steel ingot", { uses: true }).uses;

        assert.notEqual(uses[0].t, "Pulverization");
        assert.ok(uses.map(use => use.t).includes("Extractor"));

        const gear = uses.find(use => use.n === "Steel Gear");
        assert.equal(
            responses.findUse("i:steel_ingot", { type: gear.t, out: gear.n, eu: String(gear.e), dur: String(gear.d) }),
            recipeId("gear")
        );
    });
});

describe("RankingExport", () => {
    test("lists each item's ranked lines as data indexes, the line's recipe before its variants", () => {
        const pack = {
                ...miniPack.pack,
                recipes: miniPack.pack.recipes.map((recipe, i) => ({ ...recipe, id: String(i) }))
            },
            ranking = RankingExport.fromIndex(
                new RecipeIndex(new IndexBuilder(miniPack.options).build(pack).index),
                []
            );

        const position = id => miniPack.pack.recipes.findIndex(recipe => recipe.id === id),
            lines = ranking.items["i:steel_ingot"];

        assert.equal(ranking.release, "mini-1");
        assert.deepEqual(lines[0], [position("pbf_coal"), position("pbf_coal_slow")]);
        assert.deepEqual(
            lines.map(line => line[0]),
            responses.search("steel ingot").recipes.map(recipe => position(recipe.id))
        );
        assert.deepEqual(ranking.items["f:plastic"], [[position("melt_plastic")]]);
        assert.equal(typeof ranking.items["i:catalyst"], "undefined");
    });
});
