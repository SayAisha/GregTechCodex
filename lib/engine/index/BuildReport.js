import NodeKinds from "../graph/NodeKinds.js";
import SolvePhases from "../graph/SolvePhases.js";
import RecipeRoles from "../ranking/RecipeRoles.js";

class BuildReport {
    static forwardRoles = new Set([RecipeRoles.make]);
    static lateralRoles = new Set([RecipeRoles.reshape]);
    static listSize = 20;

    constructor(graph, solver, ranker, extra) {
        this.graph = graph;
        this.solver = solver;
        this.ranker = ranker;
        this.extra = extra;
    }

    toJSON(tag) {
        const graph = this.graph,
            solver = this.solver;

        const items = graph.nodes.map((node, idx) => idx).filter(idx => graph.nodes[idx].kind !== NodeKinds.group),
            involved = items.filter(idx => graph.producers[idx].length > 0 || graph.consumers[idx].length > 0);

        const inPhase = phase => involved.filter(idx => solver.phase[idx] === phase);

        const unreachable = inPhase(SolvePhases.unreached),
            closedLoop = inPhase(SolvePhases.loop);

        return {
            tag,
            builtAt: new Date().toISOString(),
            recipes: this._recipeStats(),
            items: {
                total: items.length,
                inRecipes: involved.length,
                unreachableCount: unreachable.length,
                fallbackTier: inPhase(SolvePhases.fallback).length,
                closedLoopCount: closedLoop.length,
                neverProduced: unreachable.filter(idx => graph.producers[idx].length === 0).length,
                maxTier: Math.max(...involved.map(idx => solver.tier[idx]).filter(Number.isFinite)),
                unreachable: unreachable.map(idx => this._label(idx)),
                closedLoop: closedLoop.map(idx => this._label(idx))
            },
            loops: {
                count: this.extra.sccs.length,
                largest: this.extra.sccs[0]?.length ?? 0,
                sizes: this.extra.sccs.slice(0, BuildReport.listSize).map(component => component.length)
            },
            classes: this._classStats(),
            machinesByBackwardness: [...this.ranker.backwardness]
                .sort((a, b) => b[1] - a[1])
                .slice(0, BuildReport.listSize)
                .map(([machine, share]) => ({ machine, share: Math.round(share * 1000) / 1000 })),
            biggestFamilies: [...this.ranker.familySizes]
                .sort((a, b) => b[1] - a[1])
                .slice(0, BuildReport.listSize)
                .map(([signature, size]) => ({ signature, size })),
            notConsumed: this._notConsumedStats(),
            materials: {
                entryForms: this.extra.materialEntries,
                linkedToEntryForm: this.extra.linked,
                linkedToPrecursor: this.extra.precursors
            }
        };
    }

    _label(idx) {
        const node = this.graph.nodes[idx];
        return `${node.name ?? node.id} (${node.id})`;
    }

    _recipeStats() {
        const recyclingByMachine = {};

        let scripted = 0,
            recycling = 0,
            energy = 0,
            source = 0,
            split = 0,
            regenerating = 0;

        for (const recipe of this.graph.recipes) {
            scripted += recipe.scripted ? 1 : 0;
            energy += recipe.energy ? 1 : 0;
            source += recipe.source ? 1 : 0;
            split += recipe.split ? 1 : 0;
            regenerating += recipe.outputs.length > 0 && recipe.outputs.every(line => line.net <= 0) ? 1 : 0;

            if (recipe.recycling) {
                recycling++;
                recyclingByMachine[recipe.machine] = (recyclingByMachine[recipe.machine] ?? 0) + 1;
            }
        }

        return {
            total: this.graph.recipes.length,
            scripted,
            recycling,
            recyclingByMachine,
            energy,
            source,
            split,
            regenerating
        };
    }

    _classStats() {
        const roles = {},
            classes = { forward: 0, lateral: 0, backward: 0 };

        for (const list of this.ranker.classes) {
            for (const { role } of list) {
                roles[role] = (roles[role] ?? 0) + 1;

                if (BuildReport.forwardRoles.has(role)) {
                    classes.forward++;
                } else if (BuildReport.lateralRoles.has(role)) {
                    classes.lateral++;
                } else {
                    classes.backward++;
                }
            }
        }

        return { ...classes, roles };
    }

    _notConsumedStats() {
        const counts = new Map();

        let lines = 0,
            circuits = 0;

        for (const recipe of this.graph.recipes) {
            circuits += recipe.circuit === null ? 0 : 1;

            for (const line of recipe.inputs) {
                if (!line.consumed) {
                    lines++;
                    counts.set(line.node, (counts.get(line.node) ?? 0) + 1);
                }
            }
        }

        return {
            lines,
            circuits,
            top: [...counts]
                .sort((a, b) => b[1] - a[1])
                .slice(0, BuildReport.listSize)
                .map(([node, count]) => ({ item: this._label(node), count }))
        };
    }
}

export default BuildReport;
