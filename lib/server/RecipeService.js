import ItemResolver from "../engine/runtime/ItemResolver.js";
import RecipeIndex from "../engine/runtime/RecipeIndex.js";
import WorkerResponses from "../engine/runtime/WorkerResponses.js";

import ApiError from "./ApiError.js";

// Each mode's search index, loaded on first use and kept for the life of the function instance.
class RecipeService {
    constructor(config, files) {
        this.modes = config.modes;
        this.files = files;

        this._responses = new Map();
    }

    mode(param) {
        return this.modes.includes(param) ? param : this.modes[0];
    }

    responses(mode) {
        if (!this._responses.has(mode)) {
            const index = new RecipeIndex(this.files.readIndex(mode));
            this._responses.set(mode, new WorkerResponses(index, new ItemResolver(index)));
        }

        return this._responses.get(mode);
    }

    // The recipe a card request means: a recipe number in an item's list, or a use matched by its contents.
    findCard(params) {
        const responses = this.responses(this.mode(params.get("mode"))),
            item = params.get("item") ?? "";

        const recipe =
            params.get("view") === "uses"
                ? responses.findUse(item, {
                      type: params.get("type"),
                      out: params.get("out"),
                      eu: params.get("eu"),
                      dur: params.get("dur")
                  })
                : responses.findRecipe(item, Number(params.get("r")));

        if (recipe === null) {
            throw new ApiError(404, "no such recipe");
        }

        return { index: responses.index, recipe: responses.index.recipes[recipe] };
    }
}

export default RecipeService;
