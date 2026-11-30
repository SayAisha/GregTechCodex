import Buckets from "./Buckets.js";
import RecipeRoles from "./RecipeRoles.js";

class UpstreamLinker {
    constructor(graph, entries) {
        this.graph = graph;
        this.entries = entries;
    }

    link(ranked) {
        let linked = 0;

        const out = ranked.map((list, target) => {
            const upstream = this._upstream(list, target, ranked);

            if (upstream.length === 0) {
                return list;
            }

            linked++;
            return [...upstream, ...list];
        });

        return { ranked: out, linked };
    }

    _upstream(list, target, ranked) {
        const material = this.graph.nodes[target].material;

        if (material === null || list.length === 0 || list.some(entry => entry.role === RecipeRoles.make)) {
            return [];
        }

        const source = this.entries.get(material);

        if (typeof source === "undefined" || source === target) {
            return [];
        }

        return ranked[source].filter(entry => entry.bucket === Buckets.main).map(entry => ({ ...entry, via: source }));
    }
}

export default UpstreamLinker;
