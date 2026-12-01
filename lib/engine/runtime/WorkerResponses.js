import RecipeIndex from "./RecipeIndex.js";

import Buckets from "../ranking/Buckets.js";
import RecipeRoles from "../ranking/RecipeRoles.js";

// Answers searches in the format El Levert's recipe client reads.
class WorkerResponses {
    static notFoundError = "not found";

    static protocolRoles = Object.freeze({
        [RecipeRoles.make]: "make",
        [RecipeRoles.reshape]: "reshape",
        [RecipeRoles.byproduct]: "byproduct",
        [RecipeRoles.decompose]: "recycle",
        [RecipeRoles.recycle]: "recycle",
        [RecipeRoles.fuel]: "byproduct"
    });

    constructor(index, resolver) {
        this.index = index;
        this.resolver = resolver;
    }

    search(query, options = {}) {
        const uses = options.uses ?? false;

        const found = this.resolver.resolve(query),
            alternatives = found.alternatives.map(node => this._formatAlternative(node, found.machine));

        if (found.node === null) {
            return {
                error: WorkerResponses.notFoundError,
                alternatives,
                mode: this.index.mode,
                release: this.index.tag
            };
        }

        const node = found.node,
            makes = this.index.makes(node);

        const recipes = this._filter(
            makes.map((entry, idx) => this._formatEntry(entry, idx)),
            recipe => recipe.type,
            found.machine
        );

        const upstream =
            found.machine !== null && recipes.length === 0 ? this._upstreamStep(node, found.machine) : null;

        const response = {
            release: this.index.tag,
            mode: this.index.mode,
            item: {
                id: this.index.nodes[node].id,
                name: this.index.label(node),
                tier: this.index.nodes[node].tier,
                types: this._machinesOf(node)
            },
            machineFilter: found.machine,
            hotChain: upstream !== null || WorkerResponses._showsEarlierStep(recipes, found.machine),
            alternatives,
            recipes: upstream ?? recipes
        };

        if (uses) {
            response.uses = this._filter(
                this.index.uses(node).map(recipe => this._formatUse(recipe, node)),
                use => use.t,
                found.machine
            );
        }

        return response;
    }

    findRecipe(itemId, number) {
        const node = this.index.getNode(itemId),
            entry = node === null ? undefined : this.index.makes(node)[number - 1];

        return typeof entry === "undefined" ? null : entry.recipe;
    }

    findUse(itemId, query) {
        const node = this.index.getNode(itemId);

        if (node === null) {
            return null;
        }

        const match = this.index
            .uses(node)
            .map(recipe => this._formatUse(recipe, node))
            .find(
                use =>
                    use.t === query.type &&
                    use.n === query.out &&
                    String(use.e) === String(query.eu) &&
                    String(use.d) === String(query.dur)
            );

        return match?.recipe ?? null;
    }

    _machinesOf(node) {
        return [...new Set(this.index.makes(node).map(entry => this.index.recipes[entry.recipe].machine))];
    }

    _formatAlternative(node, machine) {
        const alternative = { name: this.index.label(node), id: this.index.nodes[node].id };

        if (machine !== null) {
            alternative.hasMachine = this._machinesOf(node).some(type => this.resolver.matchesMachine(type, machine));
        }

        return alternative;
    }

    // a machine search whose every match is a linked step of another item, e.g. the hot ingot's EBF recipes
    static _showsEarlierStep(recipes, machine) {
        return machine !== null && recipes.length > 0 && recipes.every(recipe => typeof recipe.itemId === "string");
    }

    _filter(list, getType, machine) {
        return machine === null ? list : list.filter(entry => this.resolver.matchesMachine(getType(entry), machine));
    }

    // The step before an item, in the machine the search asked for: "titanium ingot ebf" finds no EBF recipe for
    // the ingot, so it shows the EBF recipes of the hot ingot its main route cools.
    _upstreamStep(node, machine) {
        const material = this.index.nodes[node].material;

        if (material === null) {
            return null;
        }

        for (const entry of this.index.makes(node)) {
            if (entry.bucket !== Buckets.main) {
                continue;
            }

            for (const line of this.index.recipes[entry.recipe].inputs) {
                if (!line.consumed || this.index.nodes[line.node].material !== material) {
                    continue;
                }

                for (const form of this.index.formsOf(line.node)) {
                    const recipes = this.index
                        .makes(form)
                        .map((source, idx) => this._formatEntry(source, idx, form))
                        .filter(recipe => this.resolver.matchesMachine(recipe.type, machine));

                    if (recipes.length > 0) {
                        return recipes;
                    }
                }
            }
        }

        return null;
    }

    _formatEntry(entry, idx, owner = null) {
        const recipe = this.index.recipes[entry.recipe];

        return {
            idx,
            ...this._formatOwner(entry, owner),
            id: recipe.id,
            type: recipe.machine,
            eu: recipe.eut,
            dur: recipe.duration,
            amp: 1,
            tier: RecipeIndex.voltageTier(recipe.eut),
            heat: recipe.heat,
            clean: recipe.cleanroom,
            ins: this._formatInputs(recipe),
            outs: this._formatOutputs(recipe.outputs),
            role: WorkerResponses.protocolRoles[entry.role],
            bucket: entry.bucket,
            badges: entry.badges,
            variants: entry.variants.map(variant => ({
                id: this.index.recipes[variant].id,
                type: this.index.recipes[variant].machine,
                ins: this._formatInputs(this.index.recipes[variant])
            })),
            features: entry.features
        };
    }

    // Recipes listed for another item carry that item, and their place in its list, so a card can be rendered.
    _formatOwner(entry, owner) {
        if (owner !== null) {
            return { itemId: this.index.nodes[owner].id, itemName: this.index.label(owner) };
        } else if (entry.via === null) {
            return {};
        }

        return {
            idx: this.index.makes(entry.via).findIndex(source => source.recipe === entry.recipe),
            itemId: this.index.nodes[entry.via].id,
            itemName: this.index.label(entry.via)
        };
    }

    _formatUse(recipeIdx, node) {
        const recipe = this.index.recipes[recipeIdx],
            main = recipe.outputs.find(line => line.node !== node) ?? recipe.outputs[0];

        return {
            recipe: recipeIdx,
            id: recipe.id,
            n: typeof main === "undefined" ? "nothing" : this.index.label(main.node),
            t: recipe.machine,
            e: recipe.eut,
            d: recipe.duration,
            i: this._formatInputs(recipe)
        };
    }

    _amount(line) {
        if (this.index.isFluid(line.node)) {
            return `${line.amount} mB `;
        }

        return line.amount === 1 ? "" : `${line.amount}x `;
    }

    _formatInputs(recipe) {
        const lines = recipe.inputs.map(
            line => `${this._amount(line)}${this.index.label(line.node)}${line.consumed ? "" : " (not consumed)"}`
        );

        if (recipe.circuit !== null) {
            lines.push(`Programmed Circuit (${recipe.circuit})`);
        }

        return lines.join(", ");
    }

    _formatOutputs(outputs) {
        return outputs
            .map(line => {
                const chance = line.chance < 1 ? ` (${Math.round(line.chance * 1000) / 10}%)` : "";
                return `${this._amount(line)}${this.index.label(line.node)}${chance}`;
            })
            .join(", ");
    }
}

export default WorkerResponses;
