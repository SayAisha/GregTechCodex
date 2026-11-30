// name search over a catalog's entries: every word must appear in the name, and names that
// start with the words, keep them together, come from GregTech itself and take part in more
// recipes rank first
export class SearchIndex {
    static preferredMod = "gregtech";

    constructor(entries) {
        this.entries = entries;
    }

    search(query) {
        const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

        if (tokens.length === 0) {
            return [];
        }

        const phrase = tokens.join(" ");
        const hits = [];

        for (const entry of this.entries) {
            const score = SearchIndex._score(entry.plain, tokens);

            if (score !== null) {
                hits.push({ entry, exact: entry.plain === phrase, ...score });
            }
        }

        return hits.sort(SearchIndex._compare).map(hit => hit.entry);
    }

    static _compare(a, b) {
        return (
            Number(b.exact) - Number(a.exact) ||
            a.cost - b.cost ||
            SearchIndex._modRank(a.entry) - SearchIndex._modRank(b.entry) ||
            a.spread - b.spread ||
            SearchIndex._recipeCount(b.entry) - SearchIndex._recipeCount(a.entry) ||
            a.entry.plain.length - b.entry.plain.length ||
            a.entry.plain.localeCompare(b.entry.plain)
        );
    }

    // among equally good name matches, the item more recipes touch is the likelier one
    static _recipeCount(entry) {
        return entry.madeBy + entry.usedIn;
    }

    static _modRank(entry) {
        return entry.mod === SearchIndex.preferredMod ? 0 : 1;
    }

    // cost per word: 0 at the start of the name, 1 at the start of a later word, 2 inside a word
    static _score(plain, tokens) {
        let cost = 0;

        let first = plain.length,
            last = 0;

        for (const token of tokens) {
            const hit = SearchIndex._find(plain, token);

            if (hit === null) {
                return null;
            }

            cost += hit.cost;
            first = Math.min(first, hit.idx);
            last = Math.max(last, hit.idx + token.length);
        }

        return { cost, spread: last - first };
    }

    static _find(plain, token) {
        if (plain.startsWith(token)) {
            return { idx: 0, cost: 0 };
        }

        const wordIdx = plain.indexOf(" " + token);

        if (wordIdx !== -1) {
            return { idx: wordIdx + 1, cost: 1 };
        }

        const idx = plain.indexOf(token);
        return idx === -1 ? null : { idx, cost: 2 };
    }
}
