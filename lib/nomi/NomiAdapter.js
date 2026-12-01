import MaterialCatalog from "./MaterialCatalog.js";
import NomiData from "./NomiData.js";

import NodeKinds from "../engine/graph/NodeKinds.js";

// Turns a decoded data.bin into the engine's pack format. Recipe ids are data.bin recipe indexes, which is also
// what the site's single-card page takes. Inputs with amount 0 (molds, data models) and crafting tools (which
// take damage instead of being used up) aren't consumed; a programmed circuit becomes the recipe's circuit.
class NomiAdapter {
    static ioTypes = Object.freeze({
        itemIn: 0,
        oreDictIn: 1,
        fluidIn: 2,
        itemOut: 3,
        fluidOut: 4
    });

    static circuitRegex = /Configuration:(\d+)/;

    constructor(options) {
        this.options = options;

        this.categoryNamespaces = new Set(options.categoryNamespaces);
        this.excludedCategories = new Set(options.excludedCategories);
        this.unobtainablePrefixes = options.unobtainablePrefixes;
        this.tools = new Set(options.tools);
    }

    adapt(data, mode) {
        const catalog = new MaterialCatalog(data, this.options);

        const items = [
            ...data.items.map(item => ({
                id: item.id,
                kind: NodeKinds.item,
                name: NomiData.displayName(item),
                ...catalog.formOf(item)
            })),
            ...data.fluids.map(fluid => ({
                id: fluid.id,
                kind: NodeKinds.fluid,
                name: NomiData.displayName(fluid),
                material: catalog.fluidMaterial(fluid),
                prefix: null
            }))
        ];

        const groups = data.oreDicts.map(oreDict => ({
            id: oreDict.id,
            name: null,
            members: oreDict.items.map(item => item.id)
        }));

        const all = data.recipes.map((recipe, idx) => this._recipe(recipe, idx)),
            recipes = all.filter(recipe => !this.excludedCategories.has(recipe.category));

        return {
            tag: `nomi-${mode}-${data.hash.slice(0, 10)}`,
            mode,
            items,
            groups,
            recipes,
            unobtainable: this._unobtainable(items, all, recipes),
            materials: catalog.materials
        };
    }

    // Items players can't obtain, so they mustn't count as raw: what only machines the pack doesn't have make,
    // and `unobtainablePrefixes` (EnderIO's alloys, which only its missing alloy smelter makes)
    _unobtainable(items, all, kept) {
        const made = new Set(kept.flatMap(recipe => recipe.outputs.map(line => line.ref))),
            lost = all.filter(recipe => !kept.includes(recipe)).flatMap(recipe => recipe.outputs.map(line => line.ref));

        const declared = items
            .map(item => item.id)
            .filter(id => this.unobtainablePrefixes.some(prefix => id.startsWith(prefix)));

        return [...new Set([...lost.filter(ref => !made.has(ref)), ...declared])];
    }

    // data.bin indexes of the recipes for machines the pack doesn't have; the site hides them too
    excludedRecipes(data) {
        return data.recipes.flatMap((recipe, idx) =>
            this.excludedCategories.has(this.categoryOf(recipe.id)) ? [idx] : []
        );
    }

    // "r:gt:electric_blast_furnace:15866" -> "gt:electric_blast_furnace", "r:craft:minecraft:x" -> "craft"
    categoryOf(id) {
        const parts = id.split(":");
        return this.categoryNamespaces.has(parts[1]) ? `${parts[1]}:${parts[2]}` : parts[1];
    }

    _recipe(recipe, idx) {
        const gt = recipe.gtRecipe,
            types = NomiAdapter.ioTypes;

        const inputs = [],
            outputs = [];

        let circuit = null;

        for (const io of recipe.items) {
            if (io.type === types.itemOut || io.type === types.fluidOut) {
                outputs.push({ ref: io.goods.id, amount: io.amount, chance: io.probability });
            } else if (io.type === types.itemIn && io.goods.id.startsWith(this.options.circuitItem)) {
                circuit = NomiAdapter._circuitNumber(io.goods);
            } else {
                const consumed = io.amount !== 0 && !this.tools.has(io.goods.id);
                inputs.push({ ref: io.goods.id, amount: consumed ? io.amount : 1, consumed });
            }
        }

        return {
            id: String(idx),
            category: this.categoryOf(recipe.id),
            machine: recipe.recipeType.name,
            eut: gt === null ? 0 : gt.voltage * gt.amperage,
            duration: gt === null ? 0 : gt.durationTicks,
            heat: gt === null ? 0 : gt.MetadataByKey("coil_heat"),
            cleanroom: gt !== null && gt.MetadataByKey("cleanroom") > 0,
            circuit,
            scripted: false,
            inputs,
            outputs
        };
    }

    static _circuitNumber(goods) {
        return Number(goods.nbt.match(NomiAdapter.circuitRegex)[1]);
    }
}

export default NomiAdapter;
