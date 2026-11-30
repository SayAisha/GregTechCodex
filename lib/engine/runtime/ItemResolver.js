import QueryText from "./QueryText.js";

import NodeKinds from "../graph/NodeKinds.js";

// Finds the item a search means. Names, material names (with their abbreviation, "Polyethylene (PE)") and the
// configured nameAliases form one name table. A query matches a name when every query word matches one of its
// words exactly, as a plural, as the start of a word, inside the name written without spaces, or with a typo.
// A trailing machine name or alias ("steel ingot ebf") filters the item's recipes to that machine.
class ItemResolver {
    static maxAlternatives = 5;
    static maxMachineWords = 4;
    static abbreviationRegex = /^(.+?)\s*\(([^()]+)\)$/;

    static minPrefixLength = 3;
    static minCompactLength = 4;
    static minInitials = 2;

    static quality = Object.freeze({ exact: 0, partial: 1, typo: 2 });

    static _materialNames(name) {
        const match = name.match(ItemResolver.abbreviationRegex);
        return match === null ? [name] : [name, match[1], match[2]];
    }

    static _compare(a, b) {
        return a.quality - b.quality || a.extra - b.extra || b.popularity - a.popularity || a.length - b.length;
    }

    constructor(index) {
        this.index = index;

        this.machineAliases = new Map(
            Object.entries(index.search.machineAliases).map(([alias, machine]) => [
                QueryText.canonical(alias),
                QueryText.canonical(machine)
            ])
        );
        this.queryAliases = Object.entries(index.search.queryAliases).map(([alias, text]) => [
            QueryText.words(alias),
            QueryText.words(text)
        ]);

        this._machines = new Set(index.recipes.map(recipe => QueryText.canonical(recipe.machine)));
        this._entries = new Map();

        this._addItemNames();
        this._addMaterialNames();
        this._addNameAliases(index.search.nameAliases);
    }

    resolve(query) {
        const text = this._applyAliases(QueryText.words(query)),
            split = this._splitMachine(text);

        const exact = this._exact(query, text);

        if (exact !== null) {
            return { ...exact, machine: null };
        } else if (split === null) {
            return this._fuzzy(text, null);
        }

        const withMachine = this._exact(null, split.words) ?? this._fuzzy(split.words, split.machine);

        if (withMachine.node !== null) {
            return { ...withMachine, machine: split.machine };
        }

        return this._fuzzy(text, null);
    }

    matchesMachine(machine, filter) {
        return QueryText.canonical(machine) === filter;
    }

    // size is the word count of the item's own name, so an alias doesn't outrank other items by being shorter.
    _addEntry(name, node, size = null) {
        const words = QueryText.words(name),
            key = words.join(" ");

        const entry = this._entries.get(key);

        if (typeof entry === "undefined") {
            this._entries.set(key, {
                words,
                wordSet: new Set(words),
                compact: words.join(""),
                initials: words.map(word => word.charAt(0)).join(""),
                size: size ?? words.length,
                nodes: [node],
                popularity: 0
            });
        } else if (!entry.nodes.includes(node)) {
            entry.nodes.push(node);
        }

        return this._entries.get(key);
    }

    _addItemNames() {
        const index = this.index;

        index.nodes.forEach((node, idx) => {
            if (node.kind !== NodeKinds.group && index.hasRecipes(idx)) {
                this._addEntry(node.name, idx);
            }
        });

        for (const entry of this._entries.values()) {
            entry.nodes.sort((a, b) => index.popularity(b) - index.popularity(a));
            entry.popularity = index.popularity(entry.nodes[0]);
        }
    }

    _addMaterialNames() {
        for (const material of this.index.materials.values()) {
            if (material.entry === null) {
                continue;
            }

            for (const name of ItemResolver._materialNames(material.name)) {
                const entry = this._addEntry(name, material.entry);

                entry.nodes = [material.entry, ...entry.nodes.filter(node => node !== material.entry)];
                entry.popularity = Math.max(entry.popularity, this.index.popularity(material.entry));
            }
        }
    }

    _addNameAliases(aliases) {
        const byName = new Map(this.index.nodes.map((node, idx) => [node.name, idx]));

        for (const [name, list] of Object.entries(aliases)) {
            const node = byName.get(name);

            if (typeof node === "undefined" || !this.index.hasRecipes(node)) {
                continue;
            }

            const size = QueryText.words(name).length;

            for (const alias of list) {
                this._addEntry(alias, node, size).popularity = this.index.popularity(node);
            }
        }
    }

    _applyAliases(words) {
        for (const [alias, replacement] of this.queryAliases) {
            for (let i = 0; i + alias.length <= words.length; i++) {
                if (alias.every((word, j) => words[i + j] === word)) {
                    words = [...words.slice(0, i), ...replacement, ...words.slice(i + alias.length)];
                    i += replacement.length - 1;
                }
            }
        }

        return words;
    }

    _splitMachine(words) {
        const limit = Math.min(ItemResolver.maxMachineWords, words.length - 1);

        for (let count = limit; count >= 1; count--) {
            const machine = this._findMachine(words.slice(-count).join(" "));

            if (machine !== null) {
                return { words: words.slice(0, -count), machine };
            }
        }

        return null;
    }

    _findMachine(text) {
        const aliased = this.machineAliases.get(text);

        if (typeof aliased !== "undefined") {
            return aliased;
        } else if (this._machines.has(text)) {
            return text;
        } else if (text.length < ItemResolver.minInitials || text.includes(" ")) {
            return null;
        }

        for (const machine of this._machines) {
            if (machine.includes(" ") && ItemResolver._initials(machine) === text) {
                return machine;
            }
        }

        return null;
    }

    static _initials(text) {
        return text
            .split(" ")
            .map(word => word.charAt(0))
            .join("");
    }

    _exact(query, words) {
        const byId = query === null ? null : this.index.getNode(query.trim());

        if (byId !== null) {
            return { node: byId, alternatives: [] };
        }

        const entry = this._entries.get(words.join(" "));
        return typeof entry === "undefined" ? null : { node: entry.nodes[0], alternatives: entry.nodes.slice(1) };
    }

    _fuzzy(words, machine) {
        const ranked = this._rank(words);

        if (ranked.length === 0) {
            return { node: null, alternatives: this._closest(words), machine };
        }

        const nodes = [...new Set(ranked.flatMap(match => match.entry.nodes))];

        return { node: nodes[0], alternatives: nodes.slice(1, ItemResolver.maxAlternatives + 1), machine };
    }

    _rank(words) {
        if (words.length === 0) {
            return [];
        }

        const matches = [];

        for (const entry of this._entries.values()) {
            const quality = this._entryQuality(words, entry);

            if (quality !== null) {
                matches.push(this._match(entry, quality, words.length));
            }
        }

        return matches.sort(ItemResolver._compare);
    }

    _match(entry, quality, matchedWords) {
        return {
            entry,
            quality,
            extra: Math.max(0, entry.size - matchedWords),
            popularity: entry.popularity,
            length: entry.compact.length
        };
    }

    _entryQuality(words, entry) {
        if (words.length === 1 && words[0].length >= ItemResolver.minInitials && words[0] === entry.initials) {
            return ItemResolver.quality.partial;
        }

        let total = 0;

        for (const word of words) {
            const quality = this._wordQuality(word, entry);

            if (quality === null) {
                return null;
            }

            total += quality;
        }

        return total;
    }

    _wordQuality(term, entry) {
        const quality = ItemResolver.quality;

        if (entry.wordSet.has(term)) {
            return quality.exact;
        } else if (QueryText.isNumber(term)) {
            return null;
        } else if (QueryText.singulars(term).some(form => entry.wordSet.has(form))) {
            return quality.exact;
        } else if (term.length >= ItemResolver.minPrefixLength && entry.words.some(word => word.startsWith(term))) {
            return quality.partial;
        } else if (term.length >= ItemResolver.minCompactLength && entry.compact.includes(term)) {
            return quality.partial;
        } else if (entry.words.some(word => QueryText.isTypo(term, word))) {
            return quality.typo;
        }

        return null;
    }

    _closest(words) {
        const scored = [];

        for (const entry of this._entries.values()) {
            const matched = words.filter(word => this._wordQuality(word, entry) !== null).length;

            if (matched > 0) {
                scored.push(this._match(entry, words.length - matched, matched));
            }
        }

        const nodes = scored.sort(ItemResolver._compare).flatMap(match => match.entry.nodes);
        return [...new Set(nodes)].slice(0, ItemResolver.maxAlternatives);
    }
}

export default ItemResolver;
