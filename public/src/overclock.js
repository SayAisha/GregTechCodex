import { TIERS, tierOf } from "./tiers.js";

// overclock math, ported from the Leveret "oceu" tag; options mirror its command flags
const mvTier = 2;
const nomiTopTier = 9;

// GTCE runs ULV recipes as LV
function baseTier(eu, ce) {
    const tier = tierOf(eu);
    return ce || tier !== 0 ? tier : 1;
}

function heatDiscount(recipeHeat, coilHeat) {
    return 0.95 ** Math.floor((coilHeat - recipeHeat) / 900);
}

function parallelOf(args, tier) {
    return Math.min(args.parallel, Math.floor((args.amperage * TIERS[tier].voltage) / args.eu));
}

function applyMultipliers(args, time, eu) {
    if (args.maintenance) {
        time = Math.floor(0.9 * time);
    }

    if (args.timeMultiplier) {
        time = Math.floor(time * args.timeMultiplier);
    }

    if (args.euMultiplier) {
        eu = Math.floor(eu * args.euMultiplier);
    }

    return { time, eu };
}

// standard and GTCE overclocking
function standard(args, tier) {
    const row = { tier, parallel: null, chance: null };

    let eu = args.eu;

    if (args.parallelize) {
        row.parallel = parallelOf(args, tier);
        eu = args.eu * row.parallel;
    }

    const ocCount = Math.max(0, tier - baseTier(eu, args.ce));

    let outEu = eu,
        time = args.duration;

    if (args.ce) {
        const speed = eu <= 16 ? 2 : 2.8;
        const oc = Math.min(Math.floor(Math.log(time) / Math.log(speed)), ocCount);

        time = Math.max(1, Math.ceil(time / speed ** oc));
        outEu = Math.floor(eu * 4 ** oc);

        // from MV up chance doubles once more, or once less for the macerator
        let chanceOcs = ocCount;

        if (tier >= mvTier) {
            chanceOcs += args.macerator ? -1 : 1;
        }

        row.chance = Math.min(100, args.chance * 2 ** chanceOcs);
    } else {
        // perfect overclocks divide time by 4, regular ones by 2
        const speed = args.perfect ? 4 : 2;
        const ocTime = Math.min(ocCount, Math.floor(Math.log(time) / Math.log(speed)));

        outEu = Math.floor(eu * 4 ** (args.parallelize && !args.perfect ? ocCount : ocTime));
        time = Math.max(1, Math.floor(args.duration / speed ** ocCount));

        if (args.subtick && ocCount > ocTime) {
            row.parallel *= speed ** (ocCount - ocTime);
        }

        row.chance = Math.min(100, args.chance + args.chanceBonus * ocCount);
    }

    return { ...row, ...applyMultipliers(args, time, outEu) };
}

// EBF and pyrolyse heat overclocking
function heated(args, tier) {
    if (args.ce) {
        return standard(args, tier);
    }

    const row = { tier, parallel: null, chance: null };

    let eu = args.eu;

    if (args.parallelize) {
        row.parallel = parallelOf(args, tier);
        eu = args.eu * row.parallel;
    }

    const minTier = baseTier(eu * heatDiscount(args.recipeHeat, args.coilHeat), false),
        maxTier = baseTier(TIERS[tier].voltage * args.amperage - 1, false);

    const ocCount = maxTier - minTier;
    const effectiveCoil = args.coilHeat + 100 * (maxTier - 2);
    const heatOcs = Math.floor((effectiveCoil - args.recipeHeat) / 1800);

    const outEu = eu * heatDiscount(args.recipeHeat, effectiveCoil) * 4 ** ocCount;
    const time = args.duration / 4 ** Math.min(ocCount, heatOcs) / 2 ** Math.max(0, ocCount - heatOcs);

    const result = applyMultipliers(args, time, outEu);
    return { ...row, eu: Math.floor(result.eu), time: Math.max(1, Math.floor(result.time)) };
}

function validate(args) {
    if (args.eu < 0) {
        throw new RangeError("EU/t can't be negative.");
    }

    if (args.duration <= 0) {
        throw new RangeError("Duration has to be longer than 0.");
    }

    if (args.chance < 0 || args.chanceBonus < 0 || args.chance > 100 || args.chanceBonus > 100) {
        throw new RangeError("Chances have to be between 0 and 100%.");
    }

    if (args.parallel < 0 || args.amperage < 0) {
        throw new RangeError("Parallel and amperage can't be negative.");
    }

    if ((args.recipeHeat || args.coilHeat) && (!args.recipeHeat || !args.coilHeat)) {
        throw new RangeError("Heat overclocking needs both the recipe heat and the coil heat.");
    }

    if (args.allTiers && args.ce) {
        throw new RangeError("GTCE has no tiers past UHV; its voltages stop at MAX, which equals UHV.");
    }
}

// one result row per tier from the recipe's own tier up, or only the chosen voltage
export function overclockRows(args) {
    validate(args);

    const calc = args.heat ? heated : standard;

    if (args.voltage !== null) {
        return [calc(args, args.voltage)];
    }

    const top = args.allTiers ? TIERS.length - 1 : nomiTopTier;
    const rows = [];

    for (let tier = baseTier(args.eu, args.ce); tier <= top; tier++) {
        rows.push(calc(args, tier));
    }

    return rows;
}

// GTCE labels its last tier MAX
export function tierLabel(args, tier) {
    return args.ce && tier === nomiTopTier ? "MAX" : TIERS[tier].name;
}
