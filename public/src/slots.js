import { formatCompact, formatChance, escapeHtml, stripTags } from "./format.js";

// inventory slots: an icon in a beveled frame that links to the goods page, with the stack size
// bottom right like vanilla and GregTech's half-size overlays (chance, not consumed) top left
export class Slots {
    static ioKinds = Object.freeze(["item", "ore", "fluid", "item", "fluid"]);

    constructor(app) {
        this.app = app;
    }

    // one recipe input or output entry from Recipe.items
    entry(entry, output) {
        const kind = Slots.ioKinds[entry.type];
        const goods = entry.goods;
        const shown = kind === "ore" ? goods.items[0] : goods;

        const attrs = {
            "data-ptr": goods.objectOffset,
            "data-kind": kind,
            "data-amount": entry.amount,
            "data-chance": output ? entry.probability : 1
        };

        return this._html(shown, {
            attrs,
            label: this._label(kind, entry.amount),
            note: this._note(entry, output),
            fluid: kind === "fluid"
        });
    }

    // the large slot at the top of a goods page
    large(goods, kind) {
        return this._html(goods, { attrs: { "data-ptr": goods.objectOffset, "data-kind": kind }, large: true });
    }

    // the machine that runs a recipe type, named on hover
    machine(type) {
        const crafter = type.defaultCrafter;

        if (crafter === null) {
            return "";
        }

        return `<span class="machine-icon" title="${escapeHtml(stripTags(crafter.name))}">${this.icon(crafter.iconId)}</span>`;
    }

    empty() {
        return `<span class="slot" aria-hidden="true"></span>`;
    }

    // an icon in a frame that is not a link, for rows that are links themselves
    frame(iconId) {
        return `<span class="slot slot-small" aria-hidden="true">${this.icon(iconId)}</span>`;
    }

    icon(iconId, size = 32) {
        const url = this.app.catalog.iconUrl(iconId);
        return url === null
            ? ""
            : `<img src="${url}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async">`;
    }

    _html(goods, { attrs, label = "", note = "", fluid = false, large = false }) {
        const name = [stripTags(goods.name), label, note].filter(Boolean).join(" ");
        const href = this.app.router.href({ item: goods.id });
        const data = Object.entries(attrs)
            .map(([key, value]) => `${key}="${escapeHtml(value)}"`)
            .join(" ");

        const labelHtml = label && `<span class="qty${fluid ? " qty-small" : ""}">${label}</span>`;
        const noteHtml = note && `<span class="note">${note}</span>`;

        return `<a class="slot${large ? " slot-large" : ""}" href="${escapeHtml(href)}" ${data} aria-label="${escapeHtml(name)}">${this.icon(goods.iconId, large ? 64 : 32)}${labelHtml}${noteHtml}</a>`;
    }

    _label(kind, amount) {
        if (kind === "fluid") {
            return amount === 0 ? "" : `${formatCompact(amount)}L`;
        }

        return amount > 1 ? formatCompact(amount) : "";
    }

    _note(entry, output) {
        if (entry.amount === 0) {
            return "NC";
        } else if (output && entry.probability < 1) {
            return formatChance(entry.probability);
        } else {
            return "";
        }
    }
}
