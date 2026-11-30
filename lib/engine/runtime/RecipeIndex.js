import NodeKinds from "../graph/NodeKinds.js";

class RecipeIndex {
    static voltageNames = [
        "ULV",
        "LV",
        "MV",
        "HV",
        "EV",
        "IV",
        "LuV",
        "ZPM",
        "UV",
        "UHV",
        "UEV",
        "UIV",
        "UXV",
        "OpV",
        "MAX"
    ];

    static voltageTier(eut) {
        const amps = Math.abs(eut);

        let tier = 0;

        while (tier < RecipeIndex.voltageNames.length - 1 && amps > 8 * 4 ** tier) {
            tier++;
        }

        return RecipeIndex.voltageNames[tier];
    }

    static _expandRecipe([id, machine, eut, duration, heat, cleanroom, circuit, inputs, outputs]) {
        return {
            id,
            machine,
            eut,
            duration,
            heat,
            cleanroom: cleanroom === 1,
            circuit,
            inputs: inputs.map(([node, amount, consumed]) => ({ node, amount, consumed: consumed === 1 })),
            outputs: outputs.map(([node, amount, chance]) => ({ node, amount, chance }))
        };
    }

    constructor(data) {
        this.tag = data.tag;
        this.mode = data.mode;
        this.builtAt = data.builtAt;
        this.featureKeys = data.featureKeys;
        this.search = data.search;

        this.nodes = data.nodes.map(([id, name, kind, tier, material, members]) => ({
            id,
            name,
            kind,
            tier,
            material,
            members
        }));

        this.materials = new Map(
            Object.entries(data.materials).map(([id, [name, entry]]) => [id, { id, name, entry }])
        );
        this.recipes = data.recipes.map(RecipeIndex._expandRecipe);

        this._makes = data.makes;
        this._uses = data.uses;
        this._byId = new Map(this.nodes.map((node, idx) => [node.id, idx]));
        this._recipesById = new Map(this.recipes.map((recipe, idx) => [recipe.id, idx]));
    }

    getNode(id) {
        return this._byId.get(id) ?? null;
    }

    getRecipe(id) {
        return this._recipesById.get(id) ?? null;
    }

    label(node) {
        return this.nodes[node].name;
    }

    isFluid(node) {
        return this.nodes[node].kind === NodeKinds.fluid;
    }

    // The items a recipe line can be: a group's members, or the item itself.
    formsOf(node) {
        return this.nodes[node].members ?? [node];
    }

    makes(node) {
        return (this._makes[node] ?? []).map(([recipe, role, bucket, score, badges, variants, features, via]) => ({
            recipe,
            role,
            bucket,
            score,
            badges,
            variants,
            via,
            features: Object.fromEntries(this.featureKeys.map((key, i) => [key, features[i]]))
        }));
    }

    uses(node) {
        return this._uses[node] ?? [];
    }

    hasRecipes(node) {
        return typeof this._makes[node] !== "undefined" || typeof this._uses[node] !== "undefined";
    }

    popularity(node) {
        const uses = this.uses(node).filter(recipe =>
            this.recipes[recipe].inputs.some(line => line.node === node && line.consumed)
        );

        return uses.length + (this._makes[node]?.length ?? 0);
    }
}

export default RecipeIndex;
