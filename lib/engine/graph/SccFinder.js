import Tarjan from "./Tarjan.js";

class SccFinder {
    constructor(graph) {
        this.graph = graph;
    }

    find() {
        return Tarjan.components(this._buildSuccessors())
            .filter(component => component.length > 1)
            .sort((a, b) => b.length - a.length);
    }

    _buildSuccessors() {
        const graph = this.graph,
            successors = Array.from({ length: graph.nodes.length }, () => new Set());

        for (const recipe of graph.recipes) {
            if (!graph.isProduction(recipe)) {
                continue;
            }

            for (const input of recipe.inputs) {
                if (!input.consumed) {
                    continue;
                }

                for (const output of recipe.outputs) {
                    if (output.net > 0) {
                        successors[input.node].add(output.node);
                    }
                }
            }
        }

        graph.nodes.forEach((node, idx) => {
            for (const member of node.members ?? []) {
                successors[member].add(idx);
            }
        });

        return successors.map(set => Array.from(set));
    }
}

export default SccFinder;
