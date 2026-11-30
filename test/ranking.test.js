import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildPack } from "./helpers.js";

import miniPack from "./fixtures/miniPack.js";

import Badges from "../lib/engine/ranking/Badges.js";
import Buckets from "../lib/engine/ranking/Buckets.js";
import RecipeRoles from "../lib/engine/ranking/RecipeRoles.js";

describe("RecipeClassifier", () => {
    const { classifier, node, recipe } = buildPack();

    const cases = [
        ["pbf_coal", "i:steel_ingot", RecipeRoles.make],
        ["ebf_dust", "i:steel_ingot", RecipeRoles.reshape],
        ["compress", "i:steel_ingot", RecipeRoles.reshape],
        ["block_arc", "i:steel_ingot", RecipeRoles.reshape],
        ["gear_recycle", "i:steel_ingot", RecipeRoles.recycle],
        ["mortar_steel", "i:steel_dust", RecipeRoles.make],
        ["ingot_dust", "i:steel_dust", RecipeRoles.make],
        ["gear_macerate", "i:steel_dust", RecipeRoles.recycle],
        ["melt", "f:steel", RecipeRoles.make],
        ["black_steel_split", "i:steel_dust", RecipeRoles.decompose],
        ["byproduct", "i:nickel_dust", RecipeRoles.byproduct],
        ["byproduct", "f:hydrogen", RecipeRoles.make],
        ["electrolysis", "f:oxygen", RecipeRoles.make],
        ["burn", "f:exhaust", RecipeRoles.fuel],
        ["titanium_cool", "i:titanium_ingot", RecipeRoles.make],
        ["mission", "i:naquadah_ore", RecipeRoles.make],
        ["mission", "i:steel_dust", RecipeRoles.make],
        ["rock_breaker", "i:cobblestone", RecipeRoles.make]
    ];

    for (const [recipeId, target, role] of cases) {
        test(`${recipeId} makes ${target} as ${role}`, () => {
            assert.equal(classifier.classify(recipe(recipeId), node(target)).role, role);
        });
    }

    test("never lists a recipe that gives back what it consumes as making that item", () => {
        const { ranker } = buildPack();
        assert.deepEqual(ranker.rank(node("i:catalyst")), []);
    });
});

describe("RecipeRanker", () => {
    test("puts the main route first, then alternatives, then recovery", () => {
        const { ranker, graph, node, recipe } = buildPack();

        const ranked = ranker.rank(node("i:steel_ingot")),
            ids = ranked.map(entry => graph.recipes[entry.recipe].id);

        assert.deepEqual(
            ranked.map(entry => entry.bucket),
            [Buckets.main, Buckets.alternatives, Buckets.alternatives, Buckets.alternatives, Buckets.recovery]
        );
        assert.equal(ids[0], "pbf_coal");
        assert.deepEqual(ranked[0].variants, [recipe("pbf_coal_slow")]);
        assert.deepEqual(ranked[0].badges, [Badges.mainRoute, Badges.scripted]);
        assert.equal(ids.at(-1), "gear_recycle");
        assert.ok(ranked.at(-1).badges.includes(Badges.recycling));
    });

    test("explains each score with its features", () => {
        const { ranker, node } = buildPack(),
            [first] = ranker.rank(node("i:steel_ingot"));

        assert.equal(first.features.witness, 1);
        assert.equal(first.features.best, 1);
        assert.equal(first.features.scripted, 1);
        assert.ok(first.score > 0);
    });

    test("ranks mission outputs as production even when the miner holds the material", () => {
        const { ranker, graph, node } = buildPack();

        const ranked = ranker.rank(node("i:steel_dust")),
            mission = ranked.find(entry => graph.recipes[entry.recipe].id === "mission");

        assert.equal(mission.role, RecipeRoles.make);
        assert.ok(ranked.slice(0, 2).every(entry => entry.role === RecipeRoles.make));
    });

    test("sorts recovery recipes into byproducts before decomposition and recycling", () => {
        const { ranker, node } = buildPack(),
            roles = ranker.rank(node("i:nickel_dust")).map(entry => entry.role);

        assert.deepEqual([...new Set(roles)], [RecipeRoles.byproduct, RecipeRoles.decompose, RecipeRoles.recycle]);
    });

    test("measures how often each machine runs recipes backwards", () => {
        const { ranker } = buildPack();

        assert.equal(ranker.backwardness.get("Primitive Blast Furnace"), 0);
        assert.ok(ranker.backwardness.get("Arc Furnace") > 0);
    });

    test("moves an overridden recipe to the top, even from inside a family", () => {
        const options = { ...miniPack.options, overrides: { "i:steel_ingot": "pbf_coal_slow" } };
        const { ranker, recipe, node } = buildPack(options),
            [first] = ranker.rank(node("i:steel_ingot"));

        assert.equal(first.recipe, recipe("pbf_coal_slow"));
        assert.deepEqual(first.variants, [recipe("pbf_coal")]);
        assert.equal(first.badges[0], Badges.override);
        assert.equal(first.bucket, Buckets.main);
    });
});
