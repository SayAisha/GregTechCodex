import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildPack } from "./helpers.js";

import miniPack from "./fixtures/miniPack.js";

import RecipeGraph from "../lib/engine/graph/RecipeGraph.js";
import SccFinder from "../lib/engine/graph/SccFinder.js";
import EngineError from "../lib/engine/errors/EngineError.js";
import SolvePhases from "../lib/engine/graph/SolvePhases.js";
import TierSolver from "../lib/engine/graph/TierSolver.js";

describe("RecipeGraph", () => {
    test("merges repeated lines and keeps circuits and tools out of the cost", () => {
        const { graph, node, recipe } = buildPack();

        const gear = graph.recipes[recipe("gear")];
        assert.equal(gear.circuit, 4);
        assert.deepEqual(gear.inputs, [{ node: node("i:steel_ingot"), amount: 4, consumed: true }]);

        const mortar = graph.recipes[recipe("mortar_steel")];
        assert.deepEqual(
            mortar.inputs.map(line => [graph.nodes[line.node].id, line.consumed]),
            [
                ["o:ingotSteel", true],
                ["i:mortar", false]
            ]
        );
    });

    test("gives a group the material and prefix its members share", () => {
        const { graph, node } = buildPack();

        assert.deepEqual(
            [graph.nodes[node("o:nuggetSteel")].material, graph.nodes[node("o:nuggetSteel")].prefix],
            ["Steel", "nugget"]
        );
        assert.equal(node("o:unused"), null);
    });

    test("nets out items on both sides of a recipe", () => {
        const { graph, recipe, node } = buildPack();

        const regenerate = graph.recipes[recipe("regenerate")];
        assert.equal(regenerate.outputs.find(line => line.node === node("i:catalyst")).net, 0);
        assert.deepEqual(graph.producers[node("i:catalyst")], []);
    });

    test("lets a source make what it needs present, like a rock breaker's cobblestone", () => {
        const { graph, recipe, node } = buildPack();

        assert.deepEqual(graph.producers[node("i:cobblestone")], [recipe("rock_breaker")]);
        assert.equal(graph.recipes[recipe("mission")].source, true);
    });

    test("flags recycling by category and by shape", () => {
        const { graph, recipe } = buildPack();
        const recycling = id => graph.recipes[recipe(id)].recycling;

        assert.equal(recycling("junk_macerate"), true);
        assert.equal(recycling("gear_slag"), true);
        assert.equal(recycling("gear_recycle"), true, "a gear melted with oxygen gives back ingots");
        assert.equal(recycling("gear_macerate"), true);
        assert.equal(recycling("hull_macerate"), true, "a machine nothing makes still breaks into materials");
        assert.equal(recycling("melt_plastic"), true);

        assert.equal(recycling("ingot_dust"), false, "grinding an ingot is a form conversion");
        assert.equal(recycling("block_arc"), false);
        assert.equal(recycling("melt"), false);
        assert.equal(recycling("ore_macerate"), false, "chanced outputs are ore processing");
        assert.equal(graph.recipes[recipe("burn")].energy, true);
    });

    test("marks a split that gives back what a material was made of, and keeps it out of production", () => {
        const { graph, recipe } = buildPack();

        assert.equal(graph.composition.isIngredient("Steel", "BlackSteel"), true);
        assert.equal(graph.recipes[recipe("black_steel_split")].split, true);
        assert.equal(graph.isProduction(graph.recipes[recipe("black_steel_split")]), false);
        assert.equal(graph.recipes[recipe("byproduct")].split, false, "water has no ingredients");
        assert.equal(graph.recipes[recipe("mission")].split, false, "sources are never splits");
    });

    test("finds loops between items", () => {
        const { graph, node } = buildPack(),
            loops = new SccFinder(graph).find();

        assert.ok(loops.some(loop => loop.includes(node("i:loop_a")) && loop.includes(node("i:loop_b"))));
    });

    test("rejects lines that reference nothing it knows", () => {
        const pack = {
            ...miniPack.pack,
            recipes: [{ ...miniPack.pack.recipes[0], inputs: [{ ref: "i:nope", amount: 1, consumed: true }] }]
        };
        assert.throws(() => RecipeGraph.build(pack, miniPack.options), EngineError);
    });
});

describe("TierSolver", () => {
    test("counts production steps from raw items and records the main routes", () => {
        const { solver, node, recipe } = buildPack();

        assert.equal(solver.tier[node("i:iron_ore")], 0);
        assert.equal(solver.tier[node("i:iron_ingot")], 1);
        assert.equal(solver.tier[node("i:steel_ingot")], 2);
        assert.equal(solver.best[node("i:steel_ingot")], recipe("pbf_coal"));
        assert.deepEqual(
            solver.witnesses[node("i:steel_ingot")].map(entry => entry.recipe).sort(),
            [recipe("pbf_coal"), recipe("pbf_coal_slow")].sort()
        );
    });

    test("settles another mod's copy of a made item with that item instead of treating it as raw", () => {
        const { solver, node } = buildPack();

        assert.equal(solver.best[node("i:other_steel_ingot")], TierSolver.groupRecipe);
        assert.equal(solver.tier[node("i:other_steel_ingot")], solver.tier[node("i:steel_ingot")]);
        assert.equal(solver.tier[node("i:other_titanium_ingot")], solver.tier[node("i:titanium_ingot")]);
        assert.equal(solver.tier[node("i:steel_nugget")], solver.tier[node("i:steel_ingot")] + 1);
    });

    test("doesn't treat an ore nothing makes as raw", () => {
        const { solver, node } = buildPack();

        assert.equal(solver.phase[node("i:gold_ore")], SolvePhases.unreached);
        assert.equal(solver.phase[node("i:gold_ingot")], SolvePhases.unreached);
    });

    test("reaches micro miner outputs through the mission", () => {
        const { solver, node, recipe } = buildPack();

        assert.equal(solver.best[node("i:naquadah_ore")], recipe("mission"));
        assert.equal(solver.tier[node("i:naquadah_ore")], solver.tier[node("i:miner")] + 1);
    });

    test("keeps recycling shortcuts out of tiers but uses them when nothing else reaches an item", () => {
        const { solver, node } = buildPack();

        assert.equal(solver.phase[node("f:slag")], SolvePhases.fallback);
        assert.equal(solver.tier[node("f:slag")], solver.tier[node("i:steel_gear")] + 1);
        assert.equal(solver.tier[node("i:black_steel_dust")], solver.tier[node("i:steel_dust")] + 1);
    });

    test("lets tool inputs gate a recipe without adding to its cost", () => {
        const { solver, node } = buildPack();

        assert.equal(solver.tier[node("f:oxygen")], 1);
        assert.equal(solver.tier[node("i:widget")], 2);
        assert.ok(Math.abs(solver.cost[node("i:widget")] - (1 + solver.cost[node("f:hydrogen")])) < 1e-9);
    });

    test("starts a closed loop from its entry recipe once the outside inputs are ready", () => {
        const { solver, node } = buildPack();

        assert.equal(solver.phase[node("i:sugar")], SolvePhases.loop);
        assert.equal(solver.best[node("i:sugar")], TierSolver.loopRecipe);
        assert.equal(solver.tier[node("i:sugar")], 1, "unpacking needs nothing from outside the loop");
        assert.equal(solver.tier[node("i:small_sugar")], 2);
        assert.equal(solver.tier[node("i:candy")], 2);
    });

    test("never starts a loop from a form conversion, which can't make the material", () => {
        const { solver, node } = buildPack();

        assert.equal(solver.phase[node("i:mystery_dust")], SolvePhases.unreached);
        assert.equal(solver.phase[node("i:mystery_small")], SolvePhases.unreached);
    });

    test("can't lower a tier through a loop", () => {
        const { solver, node } = buildPack();

        assert.equal(solver.tier[node("i:loop_a")], 2);
        assert.equal(solver.tier[node("i:loop_b")], 3);
    });

    test("leaves fluids nothing makes unreachable and makes air from nothing", () => {
        const { solver, node } = buildPack();

        assert.equal(solver.tier[node("f:orphan")], Infinity);
        assert.equal(solver.tier[node("f:water")], 0);
        assert.equal(solver.tier[node("f:air")], 1);
    });
});
