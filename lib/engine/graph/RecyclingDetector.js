import NodeKinds from "./NodeKinds.js";

// Decides which recipes break a made item back down into materials. Two rules, both from the config:
// - categories: every recipe in these categories recycles, except form conversions (grinding or melting a
//   basic form such as an ingot into another basic form of the same material).
// - structural: for packs whose recycling recipes share a machine with normal processing. A recipe in one of
//   these categories recycles when its one consumed item isn't a basic form and everything it gives back is
//   certain (no chance) and a basic form (outputPrefixes) or, with fluids, a material fluid. Grinding a crafted
//   part or machine back into dusts and ingots has that shape; ore processing has chanced or non-basic outputs.
class RecyclingDetector {
    constructor(graph, options) {
        this.graph = graph;

        this.categories = new Set(options.categories ?? []);
        this.basicPrefixes = new Set(options.formConversionPrefixes ?? []);
        this.structural = RecyclingDetector._structural(options.structural);
    }

    static _structural(options) {
        if (typeof options === "undefined") {
            return null;
        }

        return {
            categories: new Set(options.categories),
            outputPrefixes: new Set(options.outputPrefixes),
            fluids: options.fluids
        };
    }

    isRecycling(recipe) {
        if (this.categories.has(recipe.category)) {
            return !this._isFormConversion(recipe);
        } else if (this.structural?.categories.has(recipe.category)) {
            return this._isStructuralRecycling(recipe);
        }

        return false;
    }

    _consumedItems(recipe) {
        return recipe.inputs.filter(line => line.consumed && this.graph.nodes[line.node].kind !== NodeKinds.fluid);
    }

    _basicForms(node) {
        return this.graph.formsOf(node).filter(form => this.basicPrefixes.has(form.prefix));
    }

    _isFormConversion(recipe) {
        const consumed = recipe.inputs.filter(line => line.consumed);

        if (consumed.length !== 1 || recipe.outputs.length === 0) {
            return false;
        }

        const basic = this._basicForms(consumed[0].node);

        if (basic.length === 0) {
            return false;
        }

        const material = basic[0].material;

        return (
            material !== null &&
            basic.every(form => form.material === material) &&
            recipe.outputs.every(line => this.graph.nodes[line.node].material === material)
        );
    }

    _isStructuralRecycling(recipe) {
        const consumed = this._consumedItems(recipe);

        if (consumed.length !== 1 || recipe.outputs.length === 0) {
            return false;
        }

        return (
            this._basicForms(consumed[0].node).length === 0 &&
            recipe.outputs.every(line => line.chance === 1 && this._isMaterialForm(this.graph.nodes[line.node]))
        );
    }

    _isMaterialForm(node) {
        if (node.material === null) {
            return false;
        } else if (node.kind === NodeKinds.fluid) {
            return this.structural.fluids;
        }

        return this.structural.outputPrefixes.has(node.prefix);
    }
}

export default RecyclingDetector;
