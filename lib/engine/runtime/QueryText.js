// Normalizes search text the same way for queries and names: lowercase words, markup removed and number
// words turned into digits, so "Micro Miner [Tier One]" and "micro miner tier 1" compare equal.
class QueryText {
    static numberWords = Object.freeze({
        zero: "0",
        one: "1",
        two: "2",
        three: "3",
        four: "4",
        five: "5",
        six: "6",
        seven: "7",
        eight: "8",
        nine: "9",
        ten: "10",
        eleven: "11",
        twelve: "12",
        thirteen: "13",
        fourteen: "14",
        fifteen: "15",
        sixteen: "16",
        seventeen: "17",
        eighteen: "18",
        nineteen: "19",
        twenty: "20"
    });

    static markupRegex = /<[^>]*>/g;
    static wordRegex = /[a-z0-9]+(?:\.[0-9]+)?/g;
    static digitsRegex = /^[0-9.]+$/;

    static shortWordLength = 3;
    static longWordLength = 7;

    static stripMarkup(str) {
        return str.replace(QueryText.markupRegex, "");
    }

    static words(str) {
        return (QueryText.stripMarkup(str).toLowerCase().match(QueryText.wordRegex) ?? []).map(
            word => QueryText.numberWords[word] ?? word
        );
    }

    static canonical(str) {
        return QueryText.words(str).join(" ");
    }

    static isNumber(word) {
        return QueryText.digitsRegex.test(word);
    }

    static singulars(word) {
        const forms = [];

        if (word.endsWith("ies")) {
            forms.push(`${word.slice(0, -3)}y`);
        }

        if (word.endsWith("es")) {
            forms.push(word.slice(0, -2));
        }

        if (word.endsWith("s") && !word.endsWith("ss")) {
            forms.push(word.slice(0, -1));
        }

        return forms;
    }

    static typoAllowance(length) {
        return length <= QueryText.shortWordLength ? 0 : length >= QueryText.longWordLength ? 2 : 1;
    }

    static isTypo(term, word) {
        const allowed = QueryText.typoAllowance(term.length);

        return (
            allowed > 0 &&
            Math.abs(term.length - word.length) <= allowed &&
            QueryText.editDistance(term, word) <= allowed
        );
    }

    static editDistance(a, b) {
        let previous = Array.from({ length: b.length + 1 }, (_, i) => i);

        for (let i = 1; i <= a.length; i++) {
            const current = [i];

            for (let j = 1; j <= b.length; j++) {
                const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
                current.push(Math.min(previous[j] + 1, current[j - 1] + 1, substitution));
            }

            previous = current;
        }

        return previous[b.length];
    }
}

export default QueryText;
