import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Reads and writes each mode's built files: the gzipped search index, the build report and the site's ranking.
class IndexFiles {
    constructor(config) {
        this.config = config;
    }

    readIndex(mode) {
        return JSON.parse(zlib.gunzipSync(fs.readFileSync(this.config.file("indexFile", mode))));
    }

    writeIndex(mode, index) {
        return IndexFiles._write(
            this.config.file("indexFile", mode),
            zlib.gzipSync(JSON.stringify(index), { level: 9 })
        );
    }

    writeReport(mode, report) {
        return IndexFiles._write(this.config.file("reportFile", mode), JSON.stringify(report, null, 2));
    }

    writeRanking(mode, ranking) {
        return IndexFiles._write(this.config.file("rankingFile", mode), JSON.stringify(ranking));
    }

    static _write(file, body) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, body);

        return file;
    }
}

export default IndexFiles;
