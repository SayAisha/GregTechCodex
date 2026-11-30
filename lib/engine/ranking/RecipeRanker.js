import FamilySignature from "./FamilySignature.js";

import Badges from "./Badges.js";
import Buckets from "./Buckets.js";
import RecipeRoles from "./RecipeRoles.js";

class RecipeRanker {
    static featureKeys = ["witness", "best", "tierDelta", "scripted", "uniqueness", "machineBackwardness", "cost"];

    static backwardRoles = new Set([RecipeRoles.decompose, RecipeRoles.recycle]);
    static recoveryOrder = [RecipeRoles.byproduct, RecipeRoles.decompose, RecipeRoles.fuel, RecipeRoles.recycle];

    static roleBadges = Object.freeze({
        [RecipeRoles.reshape]: Badges.reshape,
        [RecipeRoles.byproduct]: Badges.byproduct,
        [RecipeRoles.decompose]: Badges.decomposition,
        [RecipeRoles.recycle]: Badges.recycling,
        [RecipeRoles.fuel]: Badges.fuel
    });

    static maxCostRatioLog = 6;
    static deltaFloor = -4;

    static _groupBy(entries, key) {
        const groups = new Map();

        for (const entry of entries) {
            const list = groups.get(entry[key]);

            if (typeof list === "undefined") {
                groups.set(entry[key], [entry]);
            } else {
                list.push(entry);
            }
        }

        return groups;
    }

    constructor(graph, solver, classifier, options) {
        this.graph = graph;
        this.solver = solver;
        this.classifier = classifier;

        this.weights = options.weights;
        this.mainCount = options.mainCount;
        this.duplicatePenalty = options.duplicatePenalty;
        this.overrides = new Map(Object.entries(options.overrides ?? {}));

        this.families = new FamilySignature(graph);
    }

    prepare() {
        const graph = this.graph;

        this.signatures = graph.recipes.map(recipe => this.families.forRecipe(recipe));
        this.familySizes = new Map();

        for (const signature of this.signatures) {
            this.familySizes.set(signature, (this.familySizes.get(signature) ?? 0) + 1);
        }

        this.classes = graph.producers.map((recipes, target) =>
            recipes.map(recipe => ({ recipe, ...this.classifier.classify(recipe, target) }))
        );

        this.backwardness = this._getBackwardness();
        return this;
    }

    rank(target) {
        const byRole = RecipeRanker._groupBy(
            this.classes[target].map(entry => this._score(entry, target)),
            "role"
        );

        const collapsed = role => this._collapse(byRole.get(role) ?? [], target);

        const make = collapsed(RecipeRoles.make),
            main = this._pickMain(make);

        const ranked = [
            ...main.map(entry => ({ ...entry, bucket: Buckets.main })),
            ...make.filter(entry => !main.includes(entry)).map(entry => ({ ...entry, bucket: Buckets.alternatives })),
            ...collapsed(RecipeRoles.reshape).map(entry => ({ ...entry, bucket: Buckets.alternatives })),
            ...RecipeRanker.recoveryOrder.flatMap(role =>
                collapsed(role).map(entry => ({ ...entry, bucket: Buckets.recovery }))
            )
        ];

        return this._applyOverride(ranked, target);
    }

    _getBackwardness() {
        const totals = new Map(),
            backward = new Map();

        for (const list of this.classes) {
            for (const { recipe, role } of list) {
                const machine = this.graph.recipes[recipe].machine;

                totals.set(machine, (totals.get(machine) ?? 0) + 1);

                if (RecipeRanker.backwardRoles.has(role)) {
                    backward.set(machine, (backward.get(machine) ?? 0) + 1);
                }
            }
        }

        return new Map(Array.from(totals, ([machine, total]) => [machine, (backward.get(machine) ?? 0) / total]));
    }

    _costRatioLog(recipeIdx, target) {
        const output = this.classifier.outputFor(this.graph.recipes[recipeIdx], target),
            ratio = this.solver.recipeCost[recipeIdx] / (output.net * output.chance) / this.solver.cost[target];

        if (!Number.isFinite(ratio)) {
            return RecipeRanker.maxCostRatioLog;
        }

        return Math.min(RecipeRanker.maxCostRatioLog, Math.max(0, Math.log10(ratio)));
    }

    _getFeatures(entry, target) {
        const { recipe: recipeIdx, role, delta } = entry,
            recipe = this.graph.recipes[recipeIdx];

        const tierDelta = Number.isFinite(delta)
            ? Math.max(RecipeRanker.deltaFloor, Math.min(1, delta)) / -RecipeRanker.deltaFloor
            : -1;

        return {
            witness: this.solver.isWitness(recipeIdx, target) ? 1 : 0,
            best: this.solver.best[target] === recipeIdx ? 1 : 0,
            tierDelta,
            scripted: recipe.scripted && role === RecipeRoles.make ? 1 : 0,
            uniqueness: 1 / (1 + Math.log2(this.familySizes.get(this.signatures[recipeIdx]))),
            machineBackwardness: this.backwardness.get(recipe.machine) ?? 0,
            cost: this._costRatioLog(recipeIdx, target) / RecipeRanker.maxCostRatioLog
        };
    }

    _score(entry, target) {
        const features = this._getFeatures(entry, target),
            weights = this.weights;

        const score =
            weights.witness * features.witness +
            weights.bestWitness * features.best +
            weights.tierDelta * features.tierDelta +
            weights.scripted * features.scripted +
            weights.uniqueness * features.uniqueness -
            weights.machineBackwardness * features.machineBackwardness -
            weights.cost * features.cost;

        return {
            recipe: entry.recipe,
            role: entry.role,
            score,
            features,
            badges: this._getBadges(this.graph.recipes[entry.recipe], entry.role, features),
            variants: []
        };
    }

    _getBadges(recipe, role, features) {
        const badges = [];

        if (features.witness === 1 && role === RecipeRoles.make) {
            badges.push(Badges.mainRoute);
        }

        if (recipe.scripted) {
            badges.push(Badges.scripted);
        }

        if (recipe.inputs.some(line => !line.consumed)) {
            badges.push(Badges.tooling);
        }

        const roleBadge = RecipeRanker.roleBadges[role];

        if (typeof roleBadge !== "undefined") {
            badges.push(roleBadge);
        }

        return badges;
    }

    _collapse(entries, target) {
        const families = new Map();

        for (const entry of [...entries].sort((a, b) => b.score - a.score)) {
            const signature = this.families.forRecipe(this.graph.recipes[entry.recipe], target),
                head = families.get(signature);

            if (typeof head === "undefined") {
                families.set(signature, { ...entry, variants: [] });
            } else {
                head.variants.push(entry.recipe);
            }
        }

        return Array.from(families.values());
    }

    _pickMain(make) {
        const remaining = [...make],
            picked = [];

        while (picked.length < this.mainCount && remaining.length > 0) {
            const usedMachines = new Set(picked.map(entry => this.graph.recipes[entry.recipe].machine));

            const adjusted = entry =>
                entry.score - (usedMachines.has(this.graph.recipes[entry.recipe].machine) ? this.duplicatePenalty : 0);

            remaining.sort((a, b) => adjusted(b) - adjusted(a));
            picked.push(remaining.shift());
        }

        return picked;
    }

    _applyOverride(ranked, target) {
        const preferred = this.overrides.get(this.graph.nodes[target].id);

        if (typeof preferred === "undefined") {
            return ranked;
        }

        const isPreferred = recipe => this.graph.recipes[recipe].id === preferred,
            idx = ranked.findIndex(entry => isPreferred(entry.recipe) || entry.variants.some(isPreferred));

        if (idx === -1) {
            return ranked;
        }

        const entry = ranked[idx],
            recipe = isPreferred(entry.recipe) ? entry.recipe : entry.variants.find(isPreferred);

        const first = {
            ...entry,
            recipe,
            bucket: Buckets.main,
            badges: [Badges.override, ...entry.badges],
            variants: [entry.recipe, ...entry.variants].filter(variant => variant !== recipe)
        };

        return [first, ...ranked.filter((_, i) => i !== idx)];
    }
}

export default RecipeRanker;
