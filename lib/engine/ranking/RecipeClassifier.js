import RecipeRoles from "./RecipeRoles.js";

class RecipeClassifier {
    constructor(graph, solver, ancestryDepth) {
        this.graph = graph;
        this.solver = solver;
        this.ancestryDepth = ancestryDepth;
    }

    classify(recipeIdx, target) {
        const recipe = this.graph.recipes[recipeIdx],
            delta = this.solver.tier[target] - this._maxInputTier(recipe);

        return { role: this._getRole(recipe, target, delta), delta };
    }

    outputFor(recipe, target) {
        return recipe.outputs.find(line => line.node === target && line.net > 0);
    }

    _getRole(recipe, target, delta) {
        if (recipe.recycling) {
            return RecipeRoles.recycle;
        } else if (recipe.energy) {
            return RecipeRoles.fuel;
        } else if (recipe.source) {
            return RecipeRoles.make;
        } else if (this.outputFor(recipe, target).chance < 1) {
            return RecipeRoles.byproduct;
        } else if (delta <= 0 && this._isSameMaterial(recipe, target)) {
            return RecipeRoles.reshape;
        } else if (this._isDecomposition(recipe, target)) {
            return RecipeRoles.decompose;
        }

        return RecipeRoles.make;
    }

    _maxInputTier(recipe) {
        let max = 0;

        for (const line of recipe.inputs) {
            max = Math.max(max, this.solver.tier[line.node]);
        }

        return max;
    }

    _consumedInputs(recipe) {
        return recipe.inputs.filter(line => line.consumed).map(line => line.node);
    }

    _materialOf(node) {
        return this.graph.nodes[node].material;
    }

    _isSameMaterial(recipe, target) {
        const material = this._materialOf(target),
            inputs = this.graph.composition.materialInputs(recipe);

        return material !== null && inputs.length > 0 && inputs.every(node => this._materialOf(node) === material);
    }

    // A split giving back one of its input's ingredients, or a recipe whose input was made from the target along
    // the main routes (up to ancestryDepth steps back).
    _isDecomposition(recipe, target) {
        if (recipe.split && this.graph.composition.splitsInto(recipe, target)) {
            return true;
        }

        const material = this._materialOf(target);

        let frontier = this._consumedInputs(recipe).filter(
            node => material === null || this._materialOf(node) !== material
        );

        const seen = new Set(frontier);

        for (let depth = 0; depth < this.ancestryDepth && frontier.length > 0; depth++) {
            const next = [];

            for (const node of frontier) {
                for (const parent of this._witnessInputs(node)) {
                    if (parent === target || (material !== null && this._materialOf(parent) === material)) {
                        return true;
                    } else if (!seen.has(parent)) {
                        seen.add(parent);
                        next.push(parent);
                    }
                }
            }

            frontier = next;
        }

        return false;
    }

    _witnessInputs(node) {
        const solver = this.solver,
            entry = this.graph.nodes[node];

        if (entry.members !== null) {
            return entry.members.filter(member => solver.tier[member] === solver.tier[node]);
        }

        const best = solver.best[node];
        return best < 0 ? [] : this._consumedInputs(this.graph.recipes[best]);
    }
}

export default RecipeClassifier;
