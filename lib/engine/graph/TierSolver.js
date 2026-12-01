import PriorityQueue from "./PriorityQueue.js";
import Tarjan from "./Tarjan.js";

import NodeKinds from "./NodeKinds.js";
import SolvePhases from "./SolvePhases.js";

class TierSolver {
    static seedRecipe = -2;
    static groupRecipe = -3;
    static loopRecipe = -4;

    static compare(a, b) {
        return a.tier - b.tier || a.cost - b.cost;
    }

    // raw.seeds: items and fluids that are free in the world. Items nothing makes are raw too (see _seed).
    constructor(graph, raw) {
        this.graph = graph;
        this.seeds = raw.seeds.map(id => graph.getNode(id)).filter(node => node !== null);
        this.excludedPrefixStarts = raw.excludedPrefixStarts ?? [];
    }

    solve() {
        const nodeCount = this.graph.nodes.length,
            recipeCount = this.graph.recipes.length;

        this.tier = new Float64Array(nodeCount).fill(Infinity);
        this.cost = new Float64Array(nodeCount).fill(Infinity);
        this.best = new Int32Array(nodeCount).fill(-1);
        this.phase = new Uint8Array(nodeCount).fill(SolvePhases.unreached);
        this.candidates = Array.from({ length: nodeCount }, () => []);

        this.recipeTier = new Float64Array(recipeCount).fill(Infinity);
        this.recipeCost = new Float64Array(recipeCount).fill(Infinity);

        this._settled = new Uint8Array(nodeCount);
        this._pending = new Int32Array(recipeCount).fill(-1);
        this._queue = new PriorityQueue(TierSolver.compare);
        this._groupsOf = this._getEffectiveGroups();
        this._twinsOf = Array.from({ length: nodeCount }, () => []);

        this._currentPhase = SolvePhases.production;
        this._seed();
        this._run();
        this._runLoops();

        this._currentPhase = SolvePhases.fallback;
        this._activate(recipe => !this.graph.isProduction(recipe));
        this._run();
        this._runLoops();

        this.witnesses = this.candidates.map((list, node) =>
            list.filter(candidate => candidate.tier === this.tier[node]).sort(TierSolver.compare)
        );

        return this;
    }

    isWitness(recipe, node) {
        return this.witnesses[node].some(candidate => candidate.recipe === recipe);
    }

    _isProduced(node) {
        const graph = this.graph;
        return graph.producers[node].some(recipe => graph.isProduction(graph.recipes[recipe]));
    }

    _getEffectiveGroups() {
        const graph = this.graph,
            groupsOf = Array.from({ length: graph.nodes.length }, () => []);

        graph.nodes.forEach((node, idx) => {
            if (node.members === null) {
                return;
            }

            const produced = node.members.filter(member => this._isProduced(member)),
                members = produced.length > 0 ? produced : node.members;

            for (const member of members) {
                groupsOf[member].push(idx);
            }
        });

        return groupsOf;
    }

    // Raw resources are the seeds and every item nothing makes, except three kinds:
    // - items the pack can't obtain (pack.unobtainable: only machines it doesn't have make them);
    // - items whose prefix starts with raw.excludedPrefixStarts: ores can't be mined in a void world;
    // - stand-ins: another mod's copy of an item that is made (same name, or same prefix of the same material),
    //   or an item's plain registry entry next to its made variants. A stand-in is obtained like the item it
    //   copies, so it settles together with the first of its made twins instead.
    _seed() {
        const graph = this.graph,
            seeds = new Set(this.seeds),
            twins = this._madeTwins();

        graph.nodes.forEach((node, idx) => {
            if (node.kind !== NodeKinds.item || this._isProduced(idx)) {
                return;
            }

            const made = TierSolver._twinKeys(node).flatMap(key => twins.get(key) ?? []);

            for (const twin of made) {
                this._twinsOf[twin].push(idx);
            }

            if (made.length === 0 && !this._isExcludedFromRaw(node, idx)) {
                seeds.add(idx);
            }
        });

        for (const node of seeds) {
            this._queue.push({ node, tier: 0, cost: 1, recipe: TierSolver.seedRecipe });
        }

        this._activate(recipe => graph.isProduction(recipe));
    }

    static _twinKeys(node) {
        const keys = [`name:${node.name}`];

        if (node.material !== null) {
            keys.push(`form:${node.prefix}:${node.material}`);
        }

        return keys;
    }

    _madeTwins() {
        const twins = new Map();

        this.graph.nodes.forEach((node, idx) => {
            if (node.kind !== NodeKinds.item || !this._isProduced(idx)) {
                return;
            }

            for (const key of TierSolver._twinKeys(node)) {
                if (!twins.has(key)) {
                    twins.set(key, []);
                }

                twins.get(key).push(idx);
            }
        });

        return twins;
    }

    _isExcludedFromRaw(node, idx) {
        if (this.graph.unobtainable.has(idx)) {
            return true;
        }

        return node.prefix !== null && this.excludedPrefixStarts.some(start => node.prefix.startsWith(start));
    }

    _activate(filter) {
        this.graph.recipes.forEach((recipe, idx) => {
            if (!filter(recipe)) {
                return;
            }

            const unsettled = new Set();

            for (const line of recipe.inputs) {
                if (this._settled[line.node] === 0) {
                    unsettled.add(line.node);
                }
            }

            this._pending[idx] = unsettled.size;

            if (unsettled.size === 0) {
                this._fire(idx);
            }
        });
    }

    _run() {
        const graph = this.graph;

        while (this._queue.size > 0) {
            const { node, tier, cost, recipe } = this._queue.pop();

            if (this._settled[node] === 1) {
                continue;
            }

            this._settled[node] = 1;
            this.tier[node] = tier;
            this.cost[node] = cost;
            this.best[node] = recipe;
            this.phase[node] = this._currentPhase;

            for (const linked of [...this._groupsOf[node], ...this._twinsOf[node]]) {
                if (this._settled[linked] === 0) {
                    this._queue.push({ node: linked, tier, cost, recipe: TierSolver.groupRecipe });
                }
            }

            for (const consumer of graph.consumers[node]) {
                if (this._pending[consumer] > 0 && --this._pending[consumer] === 0) {
                    this._fire(consumer);
                }
            }
        }
    }

    _fire(idx) {
        const recipe = this.graph.recipes[idx];

        let maxTier = 0,
            cost = 1;

        for (const line of recipe.inputs) {
            maxTier = Math.max(maxTier, this.tier[line.node]);

            if (line.consumed) {
                cost += line.amount * this.cost[line.node];
            }
        }

        const tier = maxTier + 1;

        this.recipeTier[idx] = tier;
        this.recipeCost[idx] = cost;

        for (const output of recipe.outputs) {
            if (output.net <= 0) {
                continue;
            }

            const candidate = { node: output.node, tier, cost: cost / (output.net * output.chance), recipe: idx };

            this.candidates[output.node].push(candidate);
            this._queue.push(candidate);
        }
    }

    // Production recipes reach most loops; recycling and energy recipes only fill in what production can't,
    // and can open loops of their own.
    _runLoops() {
        const phase = this._currentPhase;

        this._currentPhase = SolvePhases.loop;

        while (this._enterClosedLoops() > 0) {
            this._run();
        }

        this._currentPhase = phase;
    }

    // Closed loops (compression loops, self-feeding chemistry, micro miners and the metals they're built from)
    // are the strongly connected parts of what's still unsettled. A loop starts from one of its recipes that needs
    // only settled inputs and the loop itself: the loop items that recipe needs are taken as given one step after
    // its other inputs are ready, and everything else in the loop follows from them the normal way. Each loop uses
    // the recipe that's ready first, then the one needing the fewest loop items; see _createsMaterial.
    // Loops no other unsettled part feeds go first. Only when none of those is left do fed loops start, the
    // earliest ready ones first, so a loop waits for anything upstream that could still reach it the normal way.
    _enterClosedLoops() {
        const open = this._openNodes(),
            pending = this._pendingRecipes(open.local);

        const successors = this._loopSuccessors(open, pending),
            loops = this._findLoops(successors, pending);

        const sources = loops.filter(loop => !loop.fed);
        return this._seedLoops(open.nodes, sources.length > 0 ? sources : TierSolver._earliest(loops));
    }

    _openNodes() {
        const nodes = [],
            local = new Map();

        this.graph.nodes.forEach((node, idx) => {
            if (this._settled[idx] === 0 && (this.graph.producers[idx].length > 0 || node.members !== null)) {
                local.set(idx, nodes.length);
                nodes.push(idx);
            }
        });

        return { nodes, local };
    }

    // Recipes that haven't fired, by the open nodes blocking them (undefined for an input nothing can make) and
    // the open nodes they'd make.
    _pendingRecipes(local) {
        const pending = [];

        this.graph.recipes.forEach((recipe, idx) => {
            if (this._pending[idx] <= 0) {
                return;
            }

            const blocking = [],
                targets = [];

            let readyTier = 0;

            for (const line of recipe.inputs) {
                if (this._settled[line.node] === 0) {
                    blocking.push(local.get(line.node));
                } else {
                    readyTier = Math.max(readyTier, this.tier[line.node]);
                }
            }

            for (const output of recipe.outputs) {
                const target = local.get(output.node);

                if (output.net > 0 && typeof target !== "undefined") {
                    targets.push(target);
                }
            }

            if (targets.length > 0) {
                pending.push({ blocking, targets, readyTier, creates: this._createsMaterial(recipe) });
            }
        });

        return pending;
    }

    // Only production can start a loop. Recycling gives back what something was made of, and turning one form of a
    // material into another (dust into small dust and back) can't make the material. Processing fluids (lubricant
    // on a saw, water in a washer) don't count when items are consumed too.
    _createsMaterial(recipe) {
        if (!this.graph.isProduction(recipe)) {
            return false;
        }

        const nodes = this.graph.nodes,
            consumed = recipe.inputs.filter(line => line.consumed);

        const items = consumed.filter(line => nodes[line.node].kind !== NodeKinds.fluid),
            lines = [...(items.length > 0 ? items : consumed), ...recipe.outputs];

        const material = nodes[lines[0].node].material;
        return material === null || !lines.every(line => nodes[line.node].material === material);
    }

    _loopSuccessors(open, pending) {
        const successors = Array.from({ length: open.nodes.length }, () => new Set());

        for (const { blocking, targets } of pending) {
            for (const source of blocking) {
                if (typeof source === "undefined") {
                    continue;
                }

                for (const target of targets) {
                    successors[source].add(target);
                }
            }
        }

        open.nodes.forEach((node, i) => {
            for (const group of this._groupsOf[node]) {
                const target = open.local.get(group);

                if (typeof target !== "undefined") {
                    successors[i].add(target);
                }
            }
        });

        return successors.map(set => Array.from(set));
    }

    _findLoops(successors, pending) {
        const components = Tarjan.components(successors),
            componentOf = new Int32Array(successors.length);

        components.forEach((component, c) => {
            for (const member of component) {
                componentOf[member] = c;
            }
        });

        const fed = new Uint8Array(components.length),
            entries = new Array(components.length).fill(null);

        successors.forEach((targets, source) => {
            for (const target of targets) {
                if (componentOf[target] !== componentOf[source]) {
                    fed[componentOf[target]] = 1;
                }
            }
        });

        for (const recipe of pending) {
            for (const target of recipe.targets) {
                const c = componentOf[target];

                if (
                    recipe.creates &&
                    recipe.blocking.every(source => typeof source !== "undefined" && componentOf[source] === c)
                ) {
                    entries[c] = TierSolver._earlierEntry(entries[c], recipe);
                }
            }
        }

        return components
            .map((members, c) => ({ entry: entries[c], fed: fed[c] === 1 }))
            .filter(loop => loop.entry !== null);
    }

    static _earliest(loops) {
        const tier = Math.min(...loops.map(loop => loop.entry.readyTier));
        return loops.filter(loop => loop.entry.readyTier === tier);
    }

    static _earlierEntry(current, recipe) {
        if (current === null || recipe.readyTier < current.readyTier) {
            return recipe;
        } else if (recipe.readyTier === current.readyTier && recipe.blocking.length < current.blocking.length) {
            return recipe;
        }

        return current;
    }

    _seedLoops(nodes, loops) {
        let entered = 0;

        for (const { entry } of loops) {
            const tier = entry.readyTier + 1;

            for (const member of new Set(entry.blocking)) {
                this._queue.push({ node: nodes[member], tier, cost: tier + 1, recipe: TierSolver.loopRecipe });
                entered++;
            }
        }

        return entered;
    }
}

export default TierSolver;
