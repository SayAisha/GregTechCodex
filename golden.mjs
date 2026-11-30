// Checks golden/nomi.json against the built indexes and audits that no item lists recycling or decomposition
// first while it has a production recipe. Cases marked "confirmed" fail the run.
// Usage: node golden.mjs [normal|expert]
import fs from "node:fs";

import GoldenRunner from "./lib/engine/golden/GoldenRunner.js";
import ItemResolver from "./lib/engine/runtime/ItemResolver.js";
import RecipeIndex from "./lib/engine/runtime/RecipeIndex.js";
import WorkerResponses from "./lib/engine/runtime/WorkerResponses.js";
import IndexFiles from "./lib/nomi/IndexFiles.js";
import NomiConfig from "./lib/nomi/NomiConfig.js";

const config = NomiConfig.load(),
    files = new IndexFiles(config);

const modes = process.argv.length > 2 ? process.argv.slice(2) : config.modes,
    { cases } = JSON.parse(fs.readFileSync(config.file("goldenFile"), "utf8"));

let broken = 0;

for (const mode of modes) {
    const index = new RecipeIndex(files.readIndex(mode)),
        responses = new WorkerResponses(index, new ItemResolver(index));

    const report = new GoldenRunner(index, responses).run(
        cases.filter(entry => (entry.mode ?? config.modes[0]) === mode)
    );

    console.log(`\n== ${index.tag}`);

    for (const result of report.results) {
        const top = result.lines[0];

        console.log(
            `${result.ok ? "PASS" : "FAIL"} ${result.query}${result.confirmed ? "" : " (unconfirmed)"}: ${top === undefined ? result.reason : `${top.type} | ${top.ins}`}`
        );

        if (!result.ok) {
            for (const line of result.lines) {
                const features = Object.entries(line.features)
                    .map(([key, value]) => `${key}=${value}`)
                    .join(" ");

                console.log(`    ${line.bucket}/${line.role} ${line.type} | ${line.ins.slice(0, 80)} | ${features}`);
            }
        }

        broken += result.confirmed && !result.ok ? 1 : 0;
    }

    console.log(`${report.passed}/${report.total} golden cases pass.`);
    console.log(`${report.backwardFirst.length} items list recycling first although a production recipe exists.`);

    for (const offender of report.backwardFirst.slice(0, 20)) {
        console.log(`    ${offender.name} (${offender.item}): ${offender.role}`);
    }

    broken += report.backwardFirst.length;
}

process.exit(broken === 0 ? 0 : 1);
