import { formatNumber, formatChance, escapeHtml } from "./format.js";

// the in-game item tooltip for any slot under the pointer or keyboard focus; while one is shown,
// R opens the item's recipes and U its uses, as in JEI
export class Tooltip {
    static oreListLimit = 6;
    static offset = 14;

    constructor(app) {
        this.app = app;
        this.slot = null;

        this.box = document.createElement("div");
        this.box.className = "tooltip";
        this.box.setAttribute("role", "tooltip");
        this.box.hidden = true;
        document.body.append(this.box);

        document.addEventListener("pointerover", event => {
            if (event.pointerType === "mouse") {
                this._enter(event.target, event);
            }
        });
        document.addEventListener("pointermove", event => {
            if (this.slot !== null && event.pointerType === "mouse") {
                this._place(event.clientX, event.clientY);
            }
        });
        document.addEventListener("pointerout", event => {
            if (this.slot !== null && !this.slot.contains(event.relatedTarget)) {
                this.hide();
            }
        });
        document.addEventListener("focusin", event => this._enter(event.target, null));
        document.addEventListener("focusout", () => this.hide());
        document.addEventListener("keydown", event => this._handleKey(event));
        document.addEventListener("contextmenu", event => this._handleContextMenu(event));
    }

    hide() {
        this.slot = null;
        this.box.hidden = true;
    }

    _enter(target, pointer) {
        const slot = target.closest("[data-ptr]");

        if (slot === null || slot === this.slot) {
            return;
        }

        this.slot = slot;
        this.box.innerHTML = this._content(slot);
        this.box.hidden = false;

        if (pointer === null) {
            const rect = slot.getBoundingClientRect();
            this._place(rect.right - Tooltip.offset / 2, rect.top);
        } else {
            this._place(pointer.clientX, pointer.clientY);
        }
    }

    _content(slot) {
        const { ptr, kind, amount, chance } = slot.dataset;
        const goods = this.app.catalog.goodsAt(Number(ptr), kind);

        const lines = [`<p class="tooltip-name">${kind === "ore" ? this._oreName(goods) : goods.name}</p>`];

        if (kind === "ore") {
            lines.push(...this._oreMembers(goods));
        }

        if (typeof amount !== "undefined") {
            lines.push(this._amountLine(kind, Number(amount)));
        }

        if (typeof chance !== "undefined" && Number(chance) < 1) {
            lines.push(`<p class="tooltip-chance">${formatChance(Number(chance))} chance</p>`);
        }

        if (kind !== "ore") {
            lines.push(`<p class="tooltip-mod">${escapeHtml(goods.mod)}</p>`);
        }

        lines.push(`<p class="tooltip-hint">Click or R for recipes, U for uses</p>`);
        return lines.join("");
    }

    _oreName(ore) {
        return escapeHtml(ore.name ?? ore.id.replace(/^o:/, ""));
    }

    _oreMembers(ore) {
        const members = ore.items
            .slice(0, Tooltip.oreListLimit)
            .map(item => `<p class="tooltip-member">${item.name}</p>`);
        const rest = ore.items.length - members.length;

        if (rest > 0) {
            members.push(`<p class="tooltip-member">and ${rest} more</p>`);
        }

        return [`<p class="tooltip-detail">Any of:</p>`, ...members];
    }

    _amountLine(kind, amount) {
        if (amount === 0) {
            return `<p class="tooltip-detail">Not consumed</p>`;
        } else if (kind === "fluid") {
            return `<p class="tooltip-detail">${formatNumber(amount)} L</p>`;
        } else {
            return "";
        }
    }

    _place(x, y) {
        const width = this.box.offsetWidth,
            height = this.box.offsetHeight;

        let left = x + Tooltip.offset,
            top = y - Tooltip.offset;

        if (left + width > innerWidth - 8) {
            left = x - Tooltip.offset - width;
        }

        top = Math.max(8, Math.min(top, innerHeight - height - 8));
        this.box.style.translate = `${Math.max(8, left)}px ${top}px`;
    }

    _handleKey(event) {
        if (
            this.slot === null ||
            event.metaKey ||
            event.ctrlKey ||
            event.altKey ||
            event.target instanceof HTMLInputElement
        ) {
            return;
        }

        const key = event.key.toLowerCase();

        if (key === "r" || key === "u") {
            event.preventDefault();
            this._open(this.slot, key === "u");
        }
    }

    // right click opens uses, as in JEI
    _handleContextMenu(event) {
        const slot = event.target.closest("[data-ptr]");

        if (slot !== null) {
            event.preventDefault();
            this._open(slot, true);
        }
    }

    _open(slot, uses) {
        const { ptr, kind } = slot.dataset;
        const goods = this.app.catalog.goodsAt(Number(ptr), kind);
        const id = kind === "ore" ? goods.items[0].id : goods.id;

        this.hide();
        this.app.router.go(this.app.router.href({ item: id, uses }));
    }
}
