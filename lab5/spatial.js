const Spatial = (() => {
    const EPS = Geometry.EPS;

    function aabbOutMask(minX, minY, maxX, maxY, win) {
        let mask = 0;
        if (maxX < win.xmin - EPS) mask |= 1;
        if (minX > win.xmax + EPS) mask |= 2;
        if (maxY < win.ymin - EPS) mask |= 4;
        if (minY > win.ymax + EPS) mask |= 8;
        return mask;
    }

    class SegmentStore {
        constructor(count, worldBound = 100) {
            this.count = count;
            this.worldBound = worldBound;
            this.coords = new Float32Array(count * 4);
            this.generate();
        }

        generate() {
            const c = this.coords;
            const b = this.worldBound;
            const maxLen = b * 0.08;
            for (let i = 0; i < this.count; i++) {
                const cx = (Math.random() * 2 - 1) * b;
                const cy = (Math.random() * 2 - 1) * b;
                const angle = Math.random() * Math.PI * 2;
                const len = (0.1 + Math.random()) * maxLen;
                const dx = Math.cos(angle) * len * 0.5;
                const dy = Math.sin(angle) * len * 0.5;
                const base = i * 4;
                c[base] = cx - dx;
                c[base + 1] = cy - dy;
                c[base + 2] = cx + dx;
                c[base + 3] = cy + dy;
            }
        }
    }

    class QuadtreeNode {
        constructor(xmin, ymin, xmax, ymax, depth) {
            this.xmin = xmin;
            this.ymin = ymin;
            this.xmax = xmax;
            this.ymax = ymax;
            this.depth = depth;
            this.indices = [];
            this.children = null;
        }
    }

    class Quadtree {
        constructor(store, maxDepth = 7, capacity = 64) {
            this.store = store;
            this.maxDepth = maxDepth;
            this.capacity = capacity;
            const b = store.worldBound * 1.1;
            this.root = new QuadtreeNode(-b, -b, b, b, 0);
            this.nodeCount = 1;
            this.build();
        }

        build() {
            const c = this.store.coords;
            for (let i = 0; i < this.store.count; i++) {
                const base = i * 4;
                const x1 = c[base], y1 = c[base + 1], x2 = c[base + 2], y2 = c[base + 3];
                const minX = x1 < x2 ? x1 : x2;
                const maxX = x1 > x2 ? x1 : x2;
                const minY = y1 < y2 ? y1 : y2;
                const maxY = y1 > y2 ? y1 : y2;
                this.insert(this.root, i, minX, minY, maxX, maxY);
            }
        }

        subdivide(node) {
            const mx = (node.xmin + node.xmax) * 0.5;
            const my = (node.ymin + node.ymax) * 0.5;
            const d = node.depth + 1;
            node.children = [
                new QuadtreeNode(node.xmin, node.ymin, mx, my, d),
                new QuadtreeNode(mx, node.ymin, node.xmax, my, d),
                new QuadtreeNode(node.xmin, my, mx, node.ymax, d),
                new QuadtreeNode(mx, my, node.xmax, node.ymax, d)
            ];
            this.nodeCount += 4;

            const oldIndices = node.indices;
            node.indices = [];
            const c = this.store.coords;

            for (let k = 0; k < oldIndices.length; k++) {
                const idx = oldIndices[k];
                const base = idx * 4;
                const x1 = c[base], y1 = c[base + 1], x2 = c[base + 2], y2 = c[base + 3];
                const minX = x1 < x2 ? x1 : x2;
                const maxX = x1 > x2 ? x1 : x2;
                const minY = y1 < y2 ? y1 : y2;
                const maxY = y1 > y2 ? y1 : y2;
                const childIdx = this.getChildIndex(node, minX, minY, maxX, maxY);
                if (childIdx !== -1) {
                    node.children[childIdx].indices.push(idx);
                } else {
                    node.indices.push(idx);
                }
            }
        }

        getChildIndex(node, minX, minY, maxX, maxY) {
            const mx = (node.xmin + node.xmax) * 0.5;
            const my = (node.ymin + node.ymax) * 0.5;
            const left = maxX <= mx;
            const right = minX >= mx;
            const bottom = maxY <= my;
            const top = minY >= my;

            if (bottom && left) return 0;
            if (bottom && right) return 1;
            if (top && left) return 2;
            if (top && right) return 3;
            return -1;
        }

        insert(node, idx, minX, minY, maxX, maxY) {
            if (node.children) {
                const childIdx = this.getChildIndex(node, minX, minY, maxX, maxY);
                if (childIdx !== -1) {
                    this.insert(node.children[childIdx], idx, minX, minY, maxX, maxY);
                    return;
                }
                node.indices.push(idx);
                return;
            }

            node.indices.push(idx);
            if (node.indices.length > this.capacity && node.depth < this.maxDepth) {
                this.subdivide(node);
            }
        }

        queryClip(win, outClipped) {
            const c = this.store.coords;
            const stats = { visitedNodes: 0, testedSegments: 0, aabbRejected: 0 };
            const stack = [this.root];
            const seg = { x1: 0, y1: 0, x2: 0, y2: 0 };

            while (stack.length > 0) {
                const node = stack.pop();
                if (aabbOutMask(node.xmin, node.ymin, node.xmax, node.ymax, win) !== 0) {
                    continue;
                }
                stats.visitedNodes++;

                const indices = node.indices;
                for (let k = 0; k < indices.length; k++) {
                    const base = indices[k] * 4;
                    const x1 = c[base], y1 = c[base + 1], x2 = c[base + 2], y2 = c[base + 3];
                    const minX = x1 < x2 ? x1 : x2;
                    const maxX = x1 > x2 ? x1 : x2;
                    const minY = y1 < y2 ? y1 : y2;
                    const maxY = y1 > y2 ? y1 : y2;

                    if (aabbOutMask(minX, minY, maxX, maxY, win) !== 0) {
                        stats.aabbRejected++;
                        continue;
                    }

                    stats.testedSegments++;
                    seg.x1 = x1; seg.y1 = y1; seg.x2 = x2; seg.y2 = y2;
                    const clipped = Clipping.liangBarsky(seg, win);
                    if (clipped) outClipped.push(clipped);
                }

                if (node.children) {
                    stack.push(node.children[0], node.children[1], node.children[2], node.children[3]);
                }
            }

            return stats;
        }
    }

    function bruteForceClip(store, win, outClipped) {
        const c = store.coords;
        const stats = { visitedNodes: 0, testedSegments: 0, aabbRejected: 0 };
        const seg = { x1: 0, y1: 0, x2: 0, y2: 0 };

        for (let i = 0; i < store.count; i++) {
            const base = i * 4;
            const x1 = c[base], y1 = c[base + 1], x2 = c[base + 2], y2 = c[base + 3];
            const minX = x1 < x2 ? x1 : x2;
            const maxX = x1 > x2 ? x1 : x2;
            const minY = y1 < y2 ? y1 : y2;
            const maxY = y1 > y2 ? y1 : y2;

            if (aabbOutMask(minX, minY, maxX, maxY, win) !== 0) {
                stats.aabbRejected++;
                continue;
            }

            stats.testedSegments++;
            seg.x1 = x1; seg.y1 = y1; seg.x2 = x2; seg.y2 = y2;
            const clipped = Clipping.liangBarsky(seg, win);
            if (clipped) outClipped.push(clipped);
        }
        return stats;
    }

    return {
        aabbOutMask,
        SegmentStore,
        Quadtree,
        bruteForceClip
    };
})();