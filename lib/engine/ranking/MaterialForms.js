import RecipeRoles from "./RecipeRoles.js";

class MaterialForms {
    constructor(graph, solver, options) {
        this.graph = graph;
        this.solver = solver;

        this.excludedPrefixes = new Set(options.excludedPrefixes ?? []);
        this.excludedPrefixStarts = options.excludedPrefixStarts ?? [];
        this.preferredPrefixes = options.preferredPrefixes ?? [];
    }

    entries(ranked) {
        const entries = new Map();

        this.graph.nodes.forEach((node, idx) => {
            if (!this._isCandidate(node, ranked[idx])) {
                return;
            }

            const current = entries.get(node.material);

            if (typeof current === "undefined" || this._isBetter(idx, current)) {
                entries.set(node.material, idx);
            }
        });

        return entries;
    }

    _isCandidate(node, ranked) {
        if (node.material === null || ranked[0]?.role !== RecipeRoles.make) {
            return false;
        }

        const prefix = node.prefix;

        return (
            prefix === null ||
            (!this.excludedPrefixes.has(prefix) && !this.excludedPrefixStarts.some(start => prefix.startsWith(start)))
        );
    }

    _preference(idx) {
        const position = this.preferredPrefixes.indexOf(this.graph.nodes[idx].prefix);
        return position === -1 ? this.preferredPrefixes.length : position;
    }

    _isBetter(a, b) {
        const solver = this.solver;

        if (solver.tier[a] !== solver.tier[b]) {
            return solver.tier[a] < solver.tier[b];
        } else if (this._preference(a) !== this._preference(b)) {
            return this._preference(a) < this._preference(b);
        }

        return this.graph.consumers[a].length > this.graph.consumers[b].length;
    }
}

export default MaterialForms;
