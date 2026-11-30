import RecipeRoles from "../ranking/RecipeRoles.js";

// Checks a set of expected first recipes, plus the audit every build must pass: no item may list recycling or
// decomposition first when it has a production recipe.
class GoldenRunner {
    static shownLines = 3;

    constructor(index, responses) {
        this.index = index;
        this.responses = responses;
    }

    run(cases) {
        const results = cases.map(entry => this._check(entry));

        return {
            passed: results.filter(result => result.ok).length,
            total: results.length,
            results,
            backwardFirst: this._backwardFirst()
        };
    }

    _check(entry) {
        const out = this.responses.search(entry.query);

        if (typeof out.error !== "undefined") {
            return { ...GoldenRunner._case(entry), ok: false, reason: "item not found", lines: [] };
        }

        const top = out.recipes[0];

        return {
            ...GoldenRunner._case(entry),
            name: out.item.name,
            ok: GoldenRunner._matches(entry, out, top),
            lines: out.recipes.slice(0, GoldenRunner.shownLines)
        };
    }

    static _case(entry) {
        return { query: entry.query, note: entry.note, confirmed: entry.confirmed };
    }

    static _matches(entry, out, top) {
        if (typeof top === "undefined") {
            return false;
        } else if (typeof entry.hotChain === "boolean" && out.hotChain !== entry.hotChain) {
            return false;
        } else if (typeof entry.top === "string" && top.id !== entry.top) {
            return false;
        } else if (Array.isArray(entry.topMachines) && !entry.topMachines.includes(top.type)) {
            return false;
        } else if (Array.isArray(entry.topInputs) && !entry.topInputs.every(input => top.ins.includes(input))) {
            return false;
        } else if (Array.isArray(entry.notTopRoles) && entry.notTopRoles.includes(top.role)) {
            return false;
        } else if (Array.isArray(entry.notTopMachines) && entry.notTopMachines.includes(top.type)) {
            return false;
        }

        return true;
    }

    _backwardFirst() {
        const offenders = [];

        this.index.nodes.forEach((node, idx) => {
            const makes = this.index.makes(idx);

            if (makes.length === 0) {
                return;
            }

            const hasForward = makes.some(entry => entry.role === RecipeRoles.make),
                first = makes[0];

            if (hasForward && first.role !== RecipeRoles.make) {
                offenders.push({ item: node.id, name: node.name, role: first.role });
            }
        });

        return offenders;
    }
}

export default GoldenRunner;
