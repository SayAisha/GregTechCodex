import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// config/nomi.json: where each mode's files live, how data.bin maps to the engine's pack format, and the engine
// options. File settings contain {mode}, filled in per mode and resolved against the repository root.
class NomiConfig {
    static root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
    static defaultPath = path.join(NomiConfig.root, "config", "nomi.json");
    static modePlaceholder = "{mode}";

    static load(file = NomiConfig.defaultPath) {
        return new NomiConfig(JSON.parse(fs.readFileSync(file, "utf8")));
    }

    constructor(data) {
        Object.assign(this, data);
    }

    file(key, mode) {
        return path.join(NomiConfig.root, this[key].replace(NomiConfig.modePlaceholder, mode));
    }
}

export default NomiConfig;
