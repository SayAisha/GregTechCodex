import IndexFiles from "../nomi/IndexFiles.js";
import NomiConfig from "../nomi/NomiConfig.js";
import CardShooter from "./CardShooter.js";
import RecipeService from "./RecipeService.js";
import SearchService from "./SearchService.js";
import ShotService from "./ShotService.js";

// The API's services, created once per function instance. BASE_URL points card renders at another copy of the
// site (a local server or a preview).
class Services {
    static _instance = null;

    static get() {
        Services._instance ??= new Services(NomiConfig.load());
        return Services._instance;
    }

    constructor(config) {
        const recipes = new RecipeService(config, new IndexFiles(config)),
            siteUrl = process.env.BASE_URL ?? config.siteUrl;

        this.search = new SearchService(recipes);
        this.shot = new ShotService(recipes, new CardShooter(config.shot), siteUrl);
    }
}

export default Services;
