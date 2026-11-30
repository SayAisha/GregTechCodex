import HttpReply from "./HttpReply.js";

import ApiError from "./ApiError.js";

// /api/shot renders recipe cards.
// - item + r (or view=uses with type, out, eu and dur) picks the recipe. With format=json it answers with the
//   card's URL once the card is rendered, so the image is ready when Discord fetches it; without, with the PNG.
// - card + mode + release is that card's URL. It never changes for a release, so the CDN keeps it.
class ShotService {
    static maxPending = 32;
    static lightTheme = "light";

    constructor(recipes, shooter, siteUrl) {
        this.recipes = recipes;
        this.shooter = shooter;
        this.siteUrl = siteUrl.replace(/\/+$/, "");

        this._pending = new Map();
    }

    async handle(req, res) {
        const params = HttpReply.params(req),
            theme = params.get("theme") === ShotService.lightTheme ? ShotService.lightTheme : null;

        try {
            if (params.has("card")) {
                return HttpReply.png(res, await this._shootCard(params, theme));
            }

            const { index, recipe } = this.recipes.findCard(params),
                card = { mode: index.mode, release: index.tag, id: recipe.id, theme };

            const render = this._render(card);

            if (params.get("format") !== "json") {
                return HttpReply.png(res, await render);
            }

            await render;

            const url = this._cardPath(card);
            return HttpReply.json(res, 200, { ok: true, url, abs: `${ShotService._origin(req)}${url}` });
        } catch (err) {
            if (!(err instanceof ApiError)) {
                throw err;
            }

            return HttpReply.json(res, err.status, { ok: false, error: err.message });
        }
    }

    _shootCard(params, theme) {
        const mode = this.recipes.mode(params.get("mode")),
            index = this.recipes.responses(mode).index;

        const id = params.get("card");

        if (params.get("release") !== index.tag || index.getRecipe(id) === null) {
            throw new ApiError(404, "unknown card");
        }

        return this._render({ mode, release: index.tag, id, theme });
    }

    _cardPath(card) {
        const params = new URLSearchParams({ card: card.id, mode: card.mode, release: card.release });

        if (card.theme !== null) {
            params.set("theme", card.theme);
        }

        return `/api/shot?${params}`;
    }

    _pageUrl(card) {
        const params = new URLSearchParams({ card: card.id, mode: card.mode });

        if (card.theme !== null) {
            params.set("theme", card.theme);
        }

        return `${this.siteUrl}/?${params}`;
    }

    // Renders are shared while they run and kept for a while after, so the image request that follows a JSON
    // probe usually finds the card done. A failed render is forgotten so the next request tries again.
    _render(card) {
        const key = this._pageUrl(card);

        if (!this._pending.has(key)) {
            if (this._pending.size >= ShotService.maxPending) {
                this._pending.delete(this._pending.keys().next().value);
            }

            const render = this.shooter.shoot(key).catch(err => {
                this._pending.delete(key);
                throw err instanceof ApiError ? err : new ApiError(502, `the recipe card couldn't be rendered`);
            });

            render.catch(() => {});

            this._pending.set(key, render);
        }

        return this._pending.get(key);
    }

    static _origin(req) {
        const host = req.headers["x-forwarded-host"] ?? req.headers.host;
        return `${req.headers["x-forwarded-proto"] ?? (req.socket.encrypted ? "https" : "http")}://${host}`;
    }
}

export default ShotService;
