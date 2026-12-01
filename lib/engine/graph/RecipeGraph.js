import MaterialComposition from "./MaterialComposition.js";
import RecyclingDetector from "./RecyclingDetector.js";

import NodeKinds from "./NodeKinds.js";

import EngineError from "../errors/EngineError.js";

class RecipeGraph {
    static build(pack, options = {}) {
        const graph = new RecipeGraph(pack.groups, options);

        graph._addItems(pack.items);
        graph.unobtainable = new Set(pack.unobtainable.map(id => graph.getNode(id)).filter(node => node !== null));

        for (const recipe of pack.recipes) {
            graph._addRecipe(recipe);
        }

        graph._markRecycling(options.recycling ?? {});
        graph._markSplits(options.recycling?.formConversionPrefixes ?? []);
        graph._link();

        return graph;
    }

    static _mergeLines(lines, key) {
        const merged = new Map();

        for (const line of lines) {
            const id = key(line),
                existing = merged.get(id);

            if (typeof existing === "undefined") {
                merged.set(id, { ...line });
            } else {
                existing.amount += line.amount;
            }
        }

        return Array.from(merged.values());
    }

    static _netOutputs(inputs, outputs, source) {
        for (const output of outputs) {
            const input = inputs.find(line => line.node === output.node);

            if (typeof input === "undefined" || (source && !input.consumed)) {
                output.net = output.amount;
            } else {
                output.net = input.consumed ? Math.max(0, output.amount - input.amount) : 0;
            }
        }
    }

    constructor(groups, options = {}) {
        this.energyCategories = new Set(options.energyCategories ?? []);
        this.sourceCategories = new Set(options.sourceCategories ?? []);

        this.nodes = [];
        this.recipes = [];

        this.producers = [];
        this.consumers = [];
        this.groupsOf = [];

        this._index = new Map();
        this._groups = new Map(groups.map(group => [group.id, group]));
    }

    isProduction(recipe) {
        return !recipe.recycling && !recipe.energy && !recipe.split;
    }

    getNode(id) {
        return this._index.get(id) ?? null;
    }

    formsOf(node) {
        const entry = this.nodes[node];
        return entry.members === null ? [entry] : entry.members.map(member => this.nodes[member]);
    }

    _addItems(items) {
        for (const item of items) {
            this._addNode({ ...item, members: null });
        }
    }

    _addNode(node) {
        const idx = this.nodes.length;

        this.nodes.push(node);
        this._index.set(node.id, idx);

        return idx;
    }

    _refNode(ref) {
        const existing = this._index.get(ref);

        if (typeof existing !== "undefined") {
            return existing;
        }

        const group = this._groups.get(ref);

        if (typeof group === "undefined") {
            throw new EngineError(`Recipe line references unknown item or group ${ref}`, { ref });
        }

        const members = group.members.map(member => this._refNode(member));

        return this._addNode({
            id: group.id,
            kind: NodeKinds.group,
            name: group.name,
            material: this._shared(members, "material"),
            prefix: this._shared(members, "prefix"),
            members
        });
    }

    // A group has a material or prefix when all its members that have one agree on it.
    _shared(members, key) {
        const values = new Set();

        for (const member of members) {
            const value = this.nodes[member][key];

            if (value !== null) {
                values.add(value);
            }
        }

        return values.size === 1 ? values.values().next().value : null;
    }

    _addRecipe(raw) {
        const source = this.sourceCategories.has(raw.category);

        const inputs = RecipeGraph._mergeLines(
                raw.inputs.map(line => ({
                    node: this._refNode(line.ref),
                    amount: line.amount,
                    consumed: line.consumed
                })),
                line => `${line.node}|${line.consumed}`
            ),
            outputs = RecipeGraph._mergeLines(
                raw.outputs.map(line => ({ node: this._refNode(line.ref), amount: line.amount, chance: line.chance })),
                line => `${line.node}|${line.chance}`
            );

        RecipeGraph._netOutputs(inputs, outputs, source);

        this.recipes.push({
            id: raw.id,
            category: raw.category,
            machine: raw.machine,
            eut: raw.eut,
            duration: raw.duration,
            heat: raw.heat,
            cleanroom: raw.cleanroom,
            circuit: raw.circuit,
            scripted: raw.scripted,
            source,
            energy: this.energyCategories.has(raw.category),
            recycling: false,
            split: false,
            inputs,
            outputs
        });
    }

    _markRecycling(options) {
        const detector = new RecyclingDetector(this, options);

        for (const recipe of this.recipes) {
            recipe.recycling = detector.isRecycling(recipe);
        }
    }

    // After recycling, since only production recipes tell what a material is made of.
    _markSplits(basicPrefixes) {
        this.composition = new MaterialComposition(this, basicPrefixes);

        for (const recipe of this.recipes) {
            recipe.split = !recipe.source && this.composition.isSplit(recipe);
        }
    }

    _link() {
        const count = this.nodes.length;

        this.producers = Array.from({ length: count }, () => []);
        this.consumers = Array.from({ length: count }, () => []);
        this.groupsOf = Array.from({ length: count }, () => []);

        this.recipes.forEach((recipe, idx) => {
            for (const node of new Set(recipe.inputs.map(line => line.node))) {
                this.consumers[node].push(idx);
            }

            for (const output of recipe.outputs) {
                if (output.net > 0) {
                    this.producers[output.node].push(idx);
                }
            }
        });

        this.nodes.forEach((node, idx) => {
            for (const member of node.members ?? []) {
                this.groupsOf[member].push(idx);
            }
        });
    }
}

export default RecipeGraph;
