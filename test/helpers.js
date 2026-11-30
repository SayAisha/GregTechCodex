import miniPack from "./fixtures/miniPack.js";

import RecipeGraph from "../lib/engine/graph/RecipeGraph.js";
import TierSolver from "../lib/engine/graph/TierSolver.js";
import RecipeClassifier from "../lib/engine/ranking/RecipeClassifier.js";
import RecipeRanker from "../lib/engine/ranking/RecipeRanker.js";

export function buildPack(options = miniPack.options, pack = miniPack.pack) {
    const graph = RecipeGraph.build(pack, options),
        solver = new TierSolver(graph, options.raw).solve();

    const classifier = new RecipeClassifier(graph, solver, options.ranking.ancestryDepth),
        ranker = new RecipeRanker(graph, solver, classifier, {
            ...options.ranking,
            overrides: options.overrides
        }).prepare();

    const node = id => graph.getNode(id),
        recipe = id => graph.recipes.findIndex(entry => entry.id === id);

    return { graph, solver, classifier, ranker, node, recipe };
}
