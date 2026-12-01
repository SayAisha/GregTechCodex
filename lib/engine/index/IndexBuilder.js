import RecipeGraph from "../graph/RecipeGraph.js";
import SccFinder from "../graph/SccFinder.js";
import TierSolver from "../graph/TierSolver.js";
import MaterialForms from "../ranking/MaterialForms.js";
import RecipeClassifier from "../ranking/RecipeClassifier.js";
import RecipeRanker from "../ranking/RecipeRanker.js";
import UpstreamLinker from "../ranking/UpstreamLinker.js";
import BuildReport from "./BuildReport.js";

import NodeKinds from "../graph/NodeKinds.js";

// Turns a pack (the format is described in the README's ranking section) into the compact search index and a
// build report.
class IndexBuilder {
    static version = 1;

    static _round(value) {
        return Math.round(value * 1000) / 1000;
    }

    constructor(options, log = () => {}) {
        this.options = options;
        this.log = log;
    }

    build(pack) {
        const options = this.options;

        this.log(`Building the graph for ${pack.tag}...`);
        const graph = RecipeGraph.build(pack, options);

        this.log("Solving tiers...");
        const solver = new TierSolver(graph, options.raw).solve();

        this.log("Ranking recipes...");
        const classifier = new RecipeClassifier(graph, solver, options.ranking.ancestryDepth),
            ranker = new RecipeRanker(graph, solver, classifier, {
                ...options.ranking,
                overrides: options.overrides
            }).prepare();

        const ranked = graph.nodes.map((_, idx) => ranker.rank(idx)),
            entries = new MaterialForms(graph, solver, options.ranking.materialForms).entries(ranked);

        const linked = new UpstreamLinker(graph, entries, options.ranking.precursorPrefixes).link(ranked);

        this.log("Finding loops...");
        const sccs = new SccFinder(graph).find();

        const index = {
            version: IndexBuilder.version,
            tag: pack.tag,
            mode: pack.mode,
            builtAt: new Date().toISOString(),
            featureKeys: RecipeRanker.featureKeys,
            search: options.search,
            nodes: graph.nodes.map((node, idx) => [
                node.id,
                node.name ?? IndexBuilder._groupLabel(graph, solver, idx),
                node.kind,
                Number.isFinite(solver.tier[idx]) ? solver.tier[idx] : -1,
                node.material,
                node.members
            ]),
            materials: IndexBuilder._materials(pack.materials, entries),
            recipes: graph.recipes.map(IndexBuilder._compactRecipe),
            makes: IndexBuilder._compactMakes(linked.ranked),
            uses: IndexBuilder._buildUses(graph, solver)
        };

        const report = new BuildReport(graph, solver, ranker, {
            sccs,
            linked: linked.linked,
            precursors: linked.precursors,
            materialEntries: entries.size
        }).toJSON(pack.tag);

        return { index, report };
    }

    static _groupLabel(graph, solver, idx) {
        const node = graph.nodes[idx];

        if (node.members.length === 0) {
            return node.id;
        }

        const best = [...node.members].sort((a, b) => solver.tier[a] - solver.tier[b])[0];
        return graph.nodes[best].name ?? graph.nodes[best].id;
    }

    static _materials(materials, entries) {
        return Object.fromEntries(
            materials.map(material => [material.id, [material.name, entries.get(material.id) ?? null]])
        );
    }

    static _compactRecipe(recipe) {
        return [
            recipe.id,
            recipe.machine,
            recipe.eut,
            recipe.duration,
            recipe.heat,
            recipe.cleanroom ? 1 : 0,
            recipe.circuit,
            recipe.inputs.map(line => [line.node, line.amount, line.consumed ? 1 : 0]),
            recipe.outputs.map(line => [line.node, line.amount, line.chance])
        ];
    }

    static _compactMakes(ranked) {
        const makes = {};

        ranked.forEach((list, idx) => {
            if (list.length === 0) {
                return;
            }

            makes[idx] = list.map(entry => [
                entry.recipe,
                entry.role,
                entry.bucket,
                IndexBuilder._round(entry.score),
                entry.badges,
                entry.variants,
                RecipeRanker.featureKeys.map(key => IndexBuilder._round(entry.features[key])),
                entry.via ?? null
            ]);
        });

        return makes;
    }

    static _buildUses(graph, solver) {
        const uses = {};

        graph.nodes.forEach((node, idx) => {
            if (node.kind === NodeKinds.group) {
                return;
            }

            const recipes = new Set([
                ...graph.consumers[idx],
                ...graph.groupsOf[idx].flatMap(group => graph.consumers[group])
            ]);

            if (recipes.size === 0) {
                return;
            }

            const rank = new Map(
                Array.from(recipes, recipeIdx => {
                    const recipe = graph.recipes[recipeIdx],
                        toolOnly = recipe.inputs.every(line => line.node !== idx || !line.consumed);

                    return [recipeIdx, (graph.isProduction(recipe) ? 0 : 2) + (toolOnly ? 1 : 0)];
                })
            );

            uses[idx] = [...recipes].sort(
                (a, b) =>
                    rank.get(a) - rank.get(b) ||
                    solver.recipeTier[a] - solver.recipeTier[b] ||
                    graph.recipes[a].machine.localeCompare(graph.recipes[b].machine)
            );
        });

        return uses;
    }
}

export default IndexBuilder;
