// Ore dictionary names are a prefix followed by a material: "ingotHotTitanium", "dustSmallStainlessSteel".
class OreNames {
    static camelBoundaryRegex = /(?<=[a-z])(?=[A-Z0-9])|(?<=[0-9])(?=[A-Z])/g;
    static materialStartRegex = /^[A-Z0-9]/;

    constructor(prefixes) {
        this.prefixes = [...prefixes].sort((a, b) => b.length - a.length);
    }

    static words(material) {
        return material.split(OreNames.camelBoundaryRegex);
    }

    static displayName(material) {
        return OreNames.words(material).join(" ");
    }

    static snakeName(material) {
        return OreNames.words(material)
            .map(word => word.toLowerCase())
            .join("_");
    }

    // "meta_dust_small" -> "dustSmall"
    static camelName(snake) {
        return snake.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
    }

    parse(name) {
        for (const prefix of this.prefixes) {
            const material = name.slice(prefix.length);

            if (name.startsWith(prefix) && OreNames.materialStartRegex.test(material)) {
                return { prefix, material };
            }
        }

        return null;
    }

    isPrefix(prefix) {
        return this.prefixes.includes(prefix);
    }
}

export default OreNames;
