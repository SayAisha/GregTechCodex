import { formatNumber, escapeHtml } from "./format.js";

// rows of items and fluids that each open the goods page, with how many recipes make and use it
export class GoodsList {
    constructor(app) {
        this.app = app;
    }

    html(entries) {
        const rows = entries.map(entry => {
            const href = this.app.router.href({ item: entry.id });

            return `<li><a href="${escapeHtml(href)}">
                ${this.app.slots.frame(entry.iconId)}
                <span class="goods-name">${entry.name}</span>
                <span class="goods-mod">${escapeHtml(entry.mod)}</span>
                <span class="goods-count">${GoodsList._count(entry.madeBy, "recipe")}</span>
                <span class="goods-count">${GoodsList._count(entry.usedIn, "use")}</span>
            </a></li>`;
        });

        return `<ul class="goods">${rows.join("")}</ul>`;
    }

    static _count(n, noun) {
        return n === 0 ? "" : `${formatNumber(n)} ${n === 1 ? noun : `${noun}s`}`;
    }
}
