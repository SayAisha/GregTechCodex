import Buckets from "./Buckets.js";
import RecipeRoles from "./RecipeRoles.js";

// Puts the recipes a player actually means first when an item's own recipes are only the last step of a chain:
// - an item with no production of its own shows its material's entry form's main routes (see MaterialForms);
// - an item whose production finishes a precursor form of its own material (a hot ingot cooled in the vacuum
//   freezer, `precursorPrefixes`) shows the precursor's main routes, the EBF step, before the cooling step.
// Linked entries carry `via`, the item they belong to.
class UpstreamLinker {
    // cooling a hot ingot counts whether it gains a tier (make) or not (reshape, when a molten route is earlier)
    static finishingRoles = new Set([RecipeRoles.make, RecipeRoles.reshape]);

    constructor(graph, entries, precursorPrefixes) {
        this.graph = graph;
        this.entries = entries;
        this.precursorPrefixes = new Set(precursorPrefixes);
    }

    link(ranked) {
        let linked = 0,
            precursors = 0;

        const out = ranked.map((list, target) => {
            const entryForm = this._entryForm(list, target, ranked);

            if (entryForm.length > 0) {
                linked++;
                return [...entryForm, ...list];
            }

            const precursor = this._precursor(list, target, ranked);

            if (precursor.length > 0) {
                precursors++;
                return [...precursor, ...list];
            }

            return list;
        });

        return { ranked: out, linked, precursors };
    }

    _entryForm(list, target, ranked) {
        const material = this.graph.nodes[target].material;

        if (material === null || list.length === 0 || list.some(entry => entry.role === RecipeRoles.make)) {
            return [];
        }

        const source = this.entries.get(material);

        if (typeof source === "undefined" || source === target) {
            return [];
        }

        return UpstreamLinker._mainOf(ranked, source);
    }

    _precursor(list, target, ranked) {
        const material = this.graph.nodes[target].material;

        if (material === null) {
            return [];
        }

        for (const entry of list) {
            if (!UpstreamLinker.finishingRoles.has(entry.role)) {
                continue;
            }

            const input = this.graph.recipes[entry.recipe].inputs.find(line => {
                const node = this.graph.nodes[line.node];
                return line.consumed && node.material === material && this.precursorPrefixes.has(node.prefix);
            });

            if (typeof input === "undefined") {
                continue;
            }

            // an ore dictionary input links to the member that has the routes
            const sources = this.graph.nodes[input.node].members ?? [input.node];

            for (const source of sources) {
                const main = UpstreamLinker._mainOf(ranked, source);

                if (main.length > 0) {
                    return main;
                }
            }
        }

        return [];
    }

    static _mainOf(ranked, source) {
        return ranked[source].filter(entry => entry.bucket === Buckets.main).map(entry => ({ ...entry, via: source }));
    }
}

export default UpstreamLinker;
