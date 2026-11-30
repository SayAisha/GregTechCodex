import crypto from "node:crypto";
import fs from "node:fs";
import zlib from "node:zlib";

import { Fluid, Item, OreDict, Recipe, Repository } from "../../public/src/repository.js";

// One mode's data.bin, decoded with the site's own reader so recipe indexes match the site.
class NomiData {
    static gzipMagic = [0x1f, 0x8b];
    static markupRegex = /<[^>]*>/g;

    static displayName(goods) {
        return goods.name.replace(NomiData.markupRegex, "");
    }

    static load(file) {
        let buf = fs.readFileSync(file);

        const hash = crypto.createHash("sha1").update(buf).digest("hex");

        if (buf[0] === NomiData.gzipMagic[0] && buf[1] === NomiData.gzipMagic[1]) {
            buf = zlib.gunzipSync(buf);
        }

        return new NomiData(Repository.load(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)), hash);
    }

    constructor(repo, hash) {
        this.hash = hash;

        this.items = NomiData._objects(repo, repo.items, Item);
        this.fluids = NomiData._objects(repo, repo.fluids, Fluid);
        this.oreDicts = NomiData._objects(repo, repo.oreDicts, OreDict);
        this.recipes = NomiData._objects(repo, repo.recipes, Recipe);
    }

    static _objects(repo, pointers, prototype) {
        return Array.from(pointers, pointer => repo.GetObject(pointer, prototype));
    }
}

export default NomiData;
