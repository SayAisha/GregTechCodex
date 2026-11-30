class PriorityQueue {
    constructor(compare) {
        this.compare = compare;
        this.items = [];
    }

    get size() {
        return this.items.length;
    }

    push(item) {
        const items = this.items;
        items.push(item);

        let i = items.length - 1;

        while (i > 0) {
            const parent = (i - 1) >> 1;

            if (this.compare(items[i], items[parent]) >= 0) {
                break;
            }

            [items[i], items[parent]] = [items[parent], items[i]];
            i = parent;
        }
    }

    pop() {
        const items = this.items,
            top = items[0],
            last = items.pop();

        if (items.length > 0) {
            items[0] = last;
            this._siftDown();
        }

        return top;
    }

    _siftDown() {
        const items = this.items;

        let i = 0;

        for (;;) {
            const left = 2 * i + 1,
                right = left + 1;

            let min = i;

            if (left < items.length && this.compare(items[left], items[min]) < 0) {
                min = left;
            }

            if (right < items.length && this.compare(items[right], items[min]) < 0) {
                min = right;
            }

            if (min === i) {
                return;
            }

            [items[i], items[min]] = [items[min], items[i]];
            i = min;
        }
    }
}

export default PriorityQueue;
