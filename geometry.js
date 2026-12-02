const Geometry = (() => {
    const EPS = 1e-7;

    const eq = (a, b) => Math.abs(a - b) <= EPS;
    const lt = (a, b) => a < b - EPS;
    const le = (a, b) => a <= b + EPS;
    const gt = (a, b) => a > b + EPS;
    const ge = (a, b) => a >= b - EPS;

    const pointsEqual = (p1, p2) => eq(p1.x, p2.x) && eq(p1.y, p2.y);

    function normalizeWindow(xmin, ymin, xmax, ymax) {
        return {
            xmin: Math.min(xmin, xmax),
            ymin: Math.min(ymin, ymax),
            xmax: Math.max(xmin, xmax),
            ymax: Math.max(ymin, ymax)
        };
    }

    function signedArea(ring) {
        let area = 0;
        for (let i = 0; i < ring.length; i++) {
            const a = ring[i];
            const b = ring[(i + 1) % ring.length];
            area += a.x * b.y - b.x * a.y;
        }
        return area * 0.5;
    }

    function ensureOrientation(ring, ccw = true) {
        const area = signedArea(ring);
        if ((ccw && area < 0) || (!ccw && area > 0)) {
            return ring.slice().reverse();
        }
        return ring.slice();
    }

    function pointInRing(pt, ring) {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const xi = ring[i].x, yi = ring[i].y;
            const xj = ring[j].x, yj = ring[j].y;
            const intersect = ((yi > pt.y) !== (yj > pt.y)) &&
                (pt.x < (xj - xi) * (pt.y - yi) / ((yj - yi) || EPS) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    function parseInputFile(text) {
        const lines = text
            .split(/\r?\n/)
            .map(line => {
                const matches = line.match(/-?\d+(?:\.\d+)?/g);
                return matches ? matches.map(Number) : [];
            })
            .filter(nums => nums.length > 0);

        if (lines.length < 2) {
            throw new Error("Недостаточно данных в файле.");
        }

        const count = Math.floor(lines[0][0]);
        if (isNaN(count) || count < 0 || lines.length < count + 2) {
            throw new Error("Некорректное количество элементов или неполный файл.");
        }

        const winNums = lines[count + 1];
        if (winNums.length < 4) {
            throw new Error("Последняя строка должна содержать Xmin Ymin Xmax Ymax.");
        }
        const clipWindow = normalizeWindow(winNums[0], winNums[1], winNums[2], winNums[3]);

        const firstItem = lines[1];
        if (count > 0 && firstItem.length === 2) {
            const ring = [];
            for (let i = 1; i <= count; i++) {
                if (lines[i].length < 2) {
                    throw new Error(`Ошибка в координатах вершины #${i}.`);
                }
                ring.push({ x: lines[i][0], y: lines[i][1] });
            }
            return { mode: "polygon", polygons: [ring], window: clipWindow };
        }

        const segments = [];
        for (let i = 1; i <= count; i++) {
            if (lines[i].length < 4) {
                throw new Error(`Ошибка в координатах отрезка #${i}.`);
            }
            segments.push({
                x1: lines[i][0],
                y1: lines[i][1],
                x2: lines[i][2],
                y2: lines[i][3]
            });
        }
        return { mode: "segments", segments, window: clipWindow };
    }

    const PRESETS = {
        basic: {
            window: { xmin: -4, ymin: -3, xmax: 5, ymax: 4 },
            segments: [
                { x1: -7, y1: -5, x2: 8, y2: 6 },
                { x1: -6, y1: 2, x2: 2, y2: 6 },
                { x1: -2, y1: -1, x2: 3, y2: 2 },
                { x1: -8, y1: 5, x2: 7, y2: 5.5 },
                { x1: 2, y1: -6, x2: 7, y2: 1 },
                { x1: -5, y1: 3, x2: 6, y2: -4 },
                { x1: 0, y1: -5, x2: 0, y2: 6 }
            ],
            polygons: [[
                { x: -6, y: 0 },
                { x: -1, y: 6 },
                { x: 7, y: 3 },
                { x: 6, y: -4 },
                { x: -2, y: -5 }
            ]]
        },
        corner: {
            window: { xmin: -4, ymin: -3, xmax: 4, ymax: 3 },
            segments: [
                { x1: -6, y1: 3, x2: 6, y2: 3 },
                { x1: -4, y1: -5, x2: -4, y2: 5 },
                { x1: -4, y1: -3, x2: -4, y2: -3 },
                { x1: 4, y1: 3, x2: 4, y2: 3 },
                { x1: -6, y1: -4.5, x2: 6, y2: 4.5 },
                { x1: 4, y1: -3, x2: 7, y2: -6 },
                { x1: -4, y1: 3, x2: 0, y2: 3 }
            ],
            polygons: [[
                { x: -4, y: 0 },
                { x: 0, y: 6 },
                { x: 4, y: 3 },
                { x: 7, y: -3 },
                { x: -4, y: -3 }
            ]]
        },
        concave: {
            window: { xmin: -4, ymin: -3, xmax: 4, ymax: 3 },
            polygons: [[
                { x: -6, y: -4 },
                { x: -6, y: 5 },
                { x: -2, y: 5 },
                { x: -2, y: -1 },
                { x: 2, y: -1 },
                { x: 2, y: 5 },
                { x: 6, y: 5 },
                { x: 6, y: -4 }
            ]]
        },
        hole: {
            window: { xmin: -5, ymin: -4, xmax: 5, ymax: 4 },
            polygons: [
                [
                    { x: -7, y: -5 },
                    { x: 7, y: -5 },
                    { x: 7, y: 5 },
                    { x: -7, y: 5 }
                ],
                [
                    { x: -2, y: -2 },
                    { x: -2, y: 2 },
                    { x: 2, y: 2 },
                    { x: 2, y: -2 }
                ]
            ]
        }
    };

    function generateRandomSegments(count = 16) {
        const segments = [];
        for (let i = 0; i < count; i++) {
            segments.push({
                x1: +(Math.random() * 18 - 9).toFixed(2),
                y1: +(Math.random() * 14 - 7).toFixed(2),
                x2: +(Math.random() * 18 - 9).toFixed(2),
                y2: +(Math.random() * 14 - 7).toFixed(2)
            });
        }
        return segments;
    }

    function generateRandomConcavePolygon(vertexCount = 10) {
        const angles = [];
        for (let i = 0; i < vertexCount; i++) {
            angles.push((i / vertexCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25);
        }
        return [angles.map((angle, idx) => {
            const r = idx % 2 === 0 ? 5.5 + Math.random() * 2.5 : 1.5 + Math.random() * 2;
            return {
                x: +(Math.cos(angle) * r).toFixed(2),
                y: +(Math.sin(angle) * r).toFixed(2)
            };
        })];
    }

    return {
        EPS,
        eq,
        lt,
        le,
        gt,
        ge,
        pointsEqual,
        normalizeWindow,
        signedArea,
        ensureOrientation,
        pointInRing,
        parseInputFile,
        PRESETS,
        generateRandomSegments,
        generateRandomConcavePolygon
    };
})();