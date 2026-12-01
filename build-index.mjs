// Builds the ranked recipe index for each mode from public/data-<mode>/data.bin:
//   search-data/<mode>.json.gz          the index /api/search and /api/shot serve
//   public/data-<mode>/ranking.json     each item's recipes in ranked order, for the site
//   search-data/<mode>.report.json      build diagnostics (not committed)
// Usage: node build-index.mjs [normal|expert]
import IndexBuilder from "./lib/engine/index/IndexBuilder.js";
import RecipeIndex from "./lib/engine/runtime/RecipeIndex.js";
import IndexFiles from "./lib/nomi/IndexFiles.js";
import NomiAdapter from "./lib/nomi/NomiAdapter.js";
import NomiConfig from "./lib/nomi/NomiConfig.js";
import NomiData from "./lib/nomi/NomiData.js";
import RankingExport from "./lib/nomi/RankingExport.js";

const log = message => console.log(message);

const config = NomiConfig.load(),
    files = new IndexFiles(config);

const modes = process.argv.length > 2 ? process.argv.slice(2) : config.modes;

for (const mode of modes) {
    const started = Date.now();

    const adapter = new NomiAdapter(config.pack),
        data = NomiData.load(config.file("dataFile", mode));

    const pack = adapter.adapt(data, mode),
        { index, report } = new IndexBuilder(config.engine, log).build(pack);

    files.writeIndex(mode, index);
    files.writeRanking(mode, RankingExport.fromIndex(new RecipeIndex(index), adapter.excludedRecipes(data)));
    const reportFile = files.writeReport(mode, report);

    log(`Built ${index.tag} in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
    log(
        JSON.stringify(
            {
                recipes: report.recipes,
                items: { ...report.items, unreachable: undefined, closedLoop: undefined },
                loops: report.loops,
                classes: report.classes,
                materials: report.materials
            },
            null,
            2
        )
    );
    log(`Full report: ${reportFile}`);
}
