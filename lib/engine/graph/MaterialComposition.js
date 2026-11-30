import NodeKinds from "./NodeKinds.js";

// What each material is made of, read from the recipes that create it: a production recipe whose outputs are all
// certain basic forms (formConversionPrefixes) or fluids of one material M, made from inputs that carry other
// materials. Chanced outputs are ore byproducts, not what the input is made of.
// Black Steel's mixer takes Steel, so Steel is one of Black Steel's ingredients. Parts don't count: an Iron Drill
// Tip made from iron and steel plates doesn't make steel part of iron.
//
// A split takes apart a material that has ingredients into several materials, at least one of them an ingredient:
// centrifuging Red Steel into Steel and Black Steel. Like recycling, a split only returns what something was made
// of, so it isn't production. Minerals nothing creates (Tetrahedrite) have no ingredients, so electrolysing them
// stays production.
class MaterialComposition {
    constructor(graph, basicPrefixes) {
        this.graph = graph;
        this.basicPrefixes = new Set(basicPrefixes);
        this.ingredients = this._findIngredients();
    }

    // The consumed inputs that carry the material: the items, or the fluids when nothing else is consumed.
    materialInputs(recipe) {
        const nodes = this.graph.nodes,
            consumed = recipe.inputs.filter(line => line.consumed).map(line => line.node);

        const items = consumed.filter(node => nodes[node].kind !== NodeKinds.fluid);
        return items.length > 0 ? items : consumed;
    }

    isIngredient(material, of) {
        return this.ingredients.get(of)?.has(material) ?? false;
    }

    // The ingredient the recipe gives back for its target, if the target's material is one of an input's.
    splitsInto(recipe, target) {
        const material = this.graph.nodes[target].material;

        return (
            material !== null &&
            this.materialInputs(recipe).some(node => this.isIngredient(material, this.graph.nodes[node].material))
        );
    }

    isSplit(recipe) {
        return (
            this._outputMaterials(recipe).size > 1 &&
            recipe.outputs.some(line => line.net > 0 && this.splitsInto(recipe, line.node))
        );
    }

    _makesBasicForms(recipe) {
        return recipe.outputs.every(line => {
            const node = this.graph.nodes[line.node];

            return (
                line.chance === 1 &&
                (node.material === null || node.kind === NodeKinds.fluid || this.basicPrefixes.has(node.prefix))
            );
        });
    }

    _outputMaterials(recipe) {
        const materials = new Set();

        for (const line of recipe.outputs) {
            const material = this.graph.nodes[line.node].material;

            if (material !== null && line.net > 0) {
                materials.add(material);
            }
        }

        return materials;
    }

    _findIngredients() {
        const nodes = this.graph.nodes,
            ingredients = new Map();

        for (const recipe of this.graph.recipes) {
            const outputs = this._outputMaterials(recipe);

            if (!this.graph.isProduction(recipe) || outputs.size !== 1 || !this._makesBasicForms(recipe)) {
                continue;
            }

            const [material] = outputs;

            for (const node of this.materialInputs(recipe)) {
                const input = nodes[node].material;

                if (input === null || input === material) {
                    continue;
                }

                if (!ingredients.has(material)) {
                    ingredients.set(material, new Set());
                }

                ingredients.get(material).add(input);
            }
        }

        return ingredients;
    }
}

export default MaterialComposition;
