// the goods ids this browser opened last, newest first; storage can be unavailable (private
// windows, blocked site data), in which case the list is simply empty
export class Recents {
    static key = "nomi-recent";
    static limit = 8;

    list() {
        try {
            return JSON.parse(localStorage.getItem(Recents.key)) ?? [];
        } catch {
            return [];
        }
    }

    add(id) {
        const ids = [id, ...this.list().filter(other => other !== id)].slice(0, Recents.limit);

        try {
            localStorage.setItem(Recents.key, JSON.stringify(ids));
        } catch {}
    }
}
