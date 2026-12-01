import { Repository, Goods, Item, Fluid, OreDict, Recipe } from "./repository.js";

import { stripTags } from "./format.js";

const kinds = Object.freeze({ item: Item, fluid: Fluid, ore: OreDict });

// one pack mode's recipe database: the binary repository, icon names and the recipe ranking
export class Catalog {
    static modes = Object.freeze(["normal", "expert"]);
    static fetchAttempts = 3;

    static async load(mode) {
        const [repo, icons, ranking] = await Promise.all([
            Catalog._loadRepository(mode),
            Catalog._fetchJson(`data-${mode}/icons-v2.json`),
            Catalog._loadRanking(mode)
        ]);

        return new Catalog(mode, repo, icons, ranking);
    }

    // ranking: ranking.json's ranked lines per item, and the recipes of machines the pack doesn't have
    constructor(mode, repo, icons, ranking) {
        this.mode = mode;
        this.repo = repo;
        this.icons = icons;
        this.ranking = ranking.items;
        this.hidden = new Set(ranking.hidden.map(idx => repo.recipes[idx]));

        this.entries = [...this._entriesOf(repo.items, Item), ...this._entriesOf(repo.fluids, Fluid)];
        this.entriesById = new Map(this.entries.map(entry => [entry.id, entry]));
    }

    get recipeCount() {
        return this.repo.recipes.length - this.hidden.size;
    }

    goods(id) {
        const goods = this.repo.GetById(id);
        return goods instanceof Goods ? goods : null;
    }

    goodsAt(ptr, kind) {
        return this.repo.GetObject(ptr, kinds[kind]);
    }

    recipe(idx) {
        const ptr = this.repo.recipes[idx];
        return typeof ptr === "undefined" ? null : this.repo.GetObject(ptr, Recipe);
    }

    // ranking.json's lines first, each a representative recipe and its variants, then every
    // recipe no line holds in data order, one line each
    madeBy(goods) {
        const lines = (this.ranking[goods.id] ?? []).map(line => line.map(idx => this.repo.recipes[idx]));
        const placed = new Set(lines.flat());

        for (const ptr of this._shown(goods.production)) {
            if (!placed.has(ptr)) {
                lines.push([ptr]);
            }
        }

        return lines.map(line => this._line(line));
    }

    usedIn(goods) {
        return this._shown(goods.consumption).map(ptr => this._line([ptr]));
    }

    iconUrl(iconId) {
        const name = this.icons[iconId];
        return typeof name === "undefined" ? null : `icons/${name}.png`;
    }

    static async _loadRepository(mode) {
        const response = await Catalog._fetch(`data-${mode}/data.bin`);
        let buffer = await response.arrayBuffer();

        // the file is gzip; servers that already compress it on the wire hand it over decoded
        const bytes = new Uint8Array(buffer, 0, 2);

        if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
            const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
            buffer = await new Response(stream).arrayBuffer();
        }

        return Repository.load(buffer);
    }

    static async _loadRanking(mode) {
        const response = await fetch(`data-${mode}/ranking.json`);

        if (response.status === 404) {
            return { items: {}, hidden: [] };
        }

        if (!response.ok) {
            throw new Error(`The recipe ranking failed to load (HTTP ${response.status}).`);
        }

        return await response.json();
    }

    static async _fetchJson(url) {
        return (await Catalog._fetch(url)).json();
    }

    static async _fetch(url) {
        let failure = null;

        for (let i = 0; i < Catalog.fetchAttempts; i++) {
            try {
                const response = await fetch(url);

                if (response.ok) {
                    return response;
                }

                failure = new Error(`${url} failed to load (HTTP ${response.status}).`);
            } catch (err) {
                failure = err;
            }

            await new Promise(resolve => setTimeout(resolve, 500 * (i + 1)));
        }

        throw failure;
    }

    _shown(pointers) {
        return Array.from(pointers).filter(ptr => !this.hidden.has(ptr));
    }

    _line([ptr, ...variants]) {
        return {
            recipe: this.repo.GetObject(ptr, Recipe),
            variants: variants.map(variant => this.repo.GetObject(variant, Recipe))
        };
    }

    *_entriesOf(pointers, prototype) {
        const kind = prototype === Fluid ? "fluid" : "item";

        for (const ptr of pointers) {
            const goods = this.repo.GetObject(ptr, prototype);
            const madeBy = this._shown(goods.production).length,
                usedIn = this._shown(goods.consumption).length;

            // entries no recipe touches are placeholders and service items
            if (madeBy === 0 && usedIn === 0) {
                continue;
            }

            yield {
                ptr,
                kind,
                id: goods.id,
                name: goods.name,
                plain: stripTags(goods.name).toLowerCase(),
                mod: goods.mod,
                iconId: goods.iconId,
                madeBy,
                usedIn
            };
        }
    }
}
