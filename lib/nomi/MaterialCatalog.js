import NomiData from "./NomiData.js";
import OreNames from "./OreNames.js";

// Works out each item's prefix and material and each material's display name:
// - ore dictionary names give both for their members ("ingotSteel": ingot of Steel);
// - meta items ("gregtech:meta_plate", damage = material id) take their prefix from the registry name and their
//   material from other meta items of the same mod and damage that are in an ore dictionary;
// - fluids take the material whose snake_case name is their registry name ("gregtech:stainless_steel");
// - a material is named after the words its basic forms share ("Polyethylene (PE) Pulp", "... Bar" ->
//   "Polyethylene (PE)"), or its ore dictionary name split into words.
class MaterialCatalog {
    static metaPrefix = "meta_";

    constructor(data, options) {
        this.names = new OreNames(options.prefixes);
        this.nameForms = new Set(options.materialNameForms);

        this._forms = new Map();
        this._fluidMaterials = new Map();

        this._addItems(data.items, data.oreDicts);
        this._addFluids(data.fluids);

        this.materials = this._nameMaterials(data.items);
    }

    formOf(goods) {
        return this._forms.get(goods.id) ?? { prefix: null, material: null };
    }

    fluidMaterial(fluid) {
        return this._fluidMaterials.get(fluid.id) ?? null;
    }

    static _metaKey(item) {
        return `${item.mod}:${item.damage}`;
    }

    _registryPrefix(item) {
        if (!item.internalName.startsWith(MaterialCatalog.metaPrefix)) {
            return null;
        }

        const prefix = OreNames.camelName(item.internalName.slice(MaterialCatalog.metaPrefix.length));
        return this.names.isPrefix(prefix) ? prefix : null;
    }

    _addItems(items, oreDicts) {
        const candidates = new Map();

        for (const oreDict of oreDicts) {
            const form = this.names.parse(oreDict.id.slice(oreDict.id.indexOf(":") + 1));

            if (form === null) {
                continue;
            }

            for (const member of oreDict.items) {
                const list = candidates.get(member.id);

                if (typeof list === "undefined") {
                    candidates.set(member.id, [form]);
                } else {
                    list.push(form);
                }
            }
        }

        const metaMaterials = new Map();

        for (const item of items) {
            const registryPrefix = this._registryPrefix(item),
                form = this._pickForm(candidates.get(item.id), registryPrefix);

            if (form === null) {
                continue;
            }

            this._forms.set(item.id, form);

            if (registryPrefix !== null) {
                metaMaterials.set(MaterialCatalog._metaKey(item), form.material);
            }
        }

        for (const item of items) {
            const prefix = this._registryPrefix(item),
                material = metaMaterials.get(MaterialCatalog._metaKey(item));

            if (!this._forms.has(item.id) && prefix !== null && typeof material !== "undefined") {
                this._forms.set(item.id, { prefix, material });
            }
        }
    }

    _pickForm(candidates, registryPrefix) {
        if (typeof candidates === "undefined") {
            return null;
        }

        return candidates.find(form => form.prefix === registryPrefix) ?? candidates[0];
    }

    _addFluids(fluids) {
        const bySnake = new Map();

        for (const { material } of this._forms.values()) {
            bySnake.set(OreNames.snakeName(material), material);
        }

        for (const fluid of fluids) {
            const material = bySnake.get(fluid.internalName);

            if (typeof material !== "undefined") {
                this._fluidMaterials.set(fluid.id, material);
            }
        }
    }

    _nameMaterials(items) {
        const names = new Map();

        for (const item of items) {
            const form = this._forms.get(item.id);

            if (typeof form === "undefined") {
                continue;
            }

            if (!names.has(form.material)) {
                names.set(form.material, []);
            }

            if (this.nameForms.has(form.prefix)) {
                names.get(form.material).push(NomiData.displayName(item));
            }
        }

        return Array.from(names, ([id, forms]) => ({
            id,
            name: MaterialCatalog._sharedName(forms) ?? OreNames.displayName(id)
        }));
    }

    static _sharedName(names) {
        if (names.length < 2) {
            return null;
        }

        const split = names.map(name => name.split(" ")),
            shared = [];

        for (let i = 0; i < split[0].length - 1; i++) {
            if (!split.every(words => words[i] === split[0][i])) {
                break;
            }

            shared.push(split[0][i]);
        }

        return shared.length === 0 ? null : shared.join(" ");
    }
}

export default MaterialCatalog;
