const Clipping = (() => {
    const { EPS, pointsEqual, signedArea, ensureOrientation, pointInRing } = Geometry;

    function liangBarsky(segment, win, stats = null) {
        const dx = segment.x2 - segment.x1;
        const dy = segment.y2 - segment.y1;

        const p = [-dx, dx, -dy, dy];
        const q = [
            segment.x1 - win.xmin,
            win.xmax - segment.x1,
            segment.y1 - win.ymin,
            win.ymax - segment.y1
        ];

        let t0 = 0;
        let t1 = 1;

        for (let i = 0; i < 4; i++) {
            if (Math.abs(p[i]) <= EPS) {
                if (q[i] < -EPS) return null;
            } else {
                const t = q[i] / p[i];
                if (stats) stats.div++;
                if (p[i] < 0) {
                    if (t > t0) t0 = t;
                } else {
                    if (t < t1) t1 = t;
                }
            }
        }

        if (t0 > t1 + EPS) return null;

        const tc0 = Math.max(0, Math.min(1, t0));
        const tc1 = Math.max(0, Math.min(1, t1));
        if (tc0 > tc1 + EPS) return null;

        if (stats) stats.mul += 4;
        return {
            x1: segment.x1 + tc0 * dx,
            y1: segment.y1 + tc0 * dy,
            x2: segment.x1 + tc1 * dx,
            y2: segment.y1 + tc1 * dy
        };
    }

    function computeOutCode(x, y, win) {
        let code = 0;
        if (x < win.xmin - EPS) code |= 1;
        else if (x > win.xmax + EPS) code |= 2;
        if (y < win.ymin - EPS) code |= 4;
        else if (y > win.ymax + EPS) code |= 8;
        return code;
    }

    function sutherlandCohen(segment, win, stats = null) {
        let x1 = segment.x1, y1 = segment.y1;
        let x2 = segment.x2, y2 = segment.y2;

        let code1 = computeOutCode(x1, y1, win);
        let code2 = computeOutCode(x2, y2, win);

        for (let iter = 0; iter < 16; iter++) {
            if ((code1 | code2) === 0) {
                return { x1, y1, x2, y2 };
            }
            if ((code1 & code2) !== 0) {
                return null;
            }

            const outCode = code1 !== 0 ? code1 : code2;
            let x = 0, y = 0;
            const dx = x2 - x1;
            const dy = y2 - y1;

            if (outCode & 8) {
                x = Math.abs(dy) <= EPS ? x1 : x1 + dx * (win.ymax - y1) / dy;
                y = win.ymax;
                if (stats && Math.abs(dy) > EPS) { stats.mul++; stats.div++; }
            } else if (outCode & 4) {
                x = Math.abs(dy) <= EPS ? x1 : x1 + dx * (win.ymin - y1) / dy;
                y = win.ymin;
                if (stats && Math.abs(dy) > EPS) { stats.mul++; stats.div++; }
            } else if (outCode & 2) {
                y = Math.abs(dx) <= EPS ? y1 : y1 + dy * (win.xmax - x1) / dx;
                x = win.xmax;
                if (stats && Math.abs(dx) > EPS) { stats.mul++; stats.div++; }
            } else if (outCode & 1) {
                y = Math.abs(dx) <= EPS ? y1 : y1 + dy * (win.xmin - x1) / dx;
                x = win.xmin;
                if (stats && Math.abs(dx) > EPS) { stats.mul++; stats.div++; }
            }

            if (outCode === code1) {
                x1 = x;
                y1 = y;
                code1 = computeOutCode(x1, y1, win);
            } else {
                x2 = x;
                y2 = y;
                code2 = computeOutCode(x2, y2, win);
            }
        }
        return null;
    }

    function perimeterParam(pt, win) {
        const w = win.xmax - win.xmin;
        const h = win.ymax - win.ymin;
        if (Math.abs(pt.y - win.ymin) <= EPS * 10) return Math.max(0, Math.min(w, pt.x - win.xmin));
        if (Math.abs(pt.x - win.xmax) <= EPS * 10) return w + Math.max(0, Math.min(h, pt.y - win.ymin));
        if (Math.abs(pt.y - win.ymax) <= EPS * 10) return w + h + Math.max(0, Math.min(w, win.xmax - pt.x));
        return 2 * w + h + Math.max(0, Math.min(h, win.ymax - pt.y));
    }

    function isInsideStrict(pt, win) {
        return pt.x > win.xmin + EPS && pt.x < win.xmax - EPS &&
               pt.y > win.ymin + EPS && pt.y < win.ymax - EPS;
    }

    function isInsideLoose(pt, win) {
        return pt.x >= win.xmin - EPS && pt.x <= win.xmax + EPS &&
               pt.y >= win.ymin - EPS && pt.y <= win.ymax + EPS;
    }

    function weilerAthertonSingleRing(ring, win, isHole = false) {
        const subject = ensureOrientation(ring, !isHole);
        const n = subject.length;
        if (n < 3) return [];

        const winRing = [
            { x: win.xmin, y: win.ymin },
            { x: win.xmax, y: win.ymin },
            { x: win.xmax, y: win.ymax },
            { x: win.xmin, y: win.ymax }
        ];

        const subjNodes = [];
        const clipNodes = winRing.map(pt => ({
            x: pt.x,
            y: pt.y,
            s: perimeterParam(pt, win),
            isInter: false,
            type: null,
            link: null
        }));

        let hasIntersections = false;

        for (let i = 0; i < n; i++) {
            const a = subject[i];
            const b = subject[(i + 1) % n];

            subjNodes.push({
                x: a.x,
                y: a.y,
                isInter: false,
                type: null,
                link: null,
                visited: false
            });

            const clipped = liangBarsky({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }, win);
            if (!clipped) continue;

            const pStart = { x: clipped.x1, y: clipped.y1 };
            const pEnd = { x: clipped.x2, y: clipped.y2 };
            if (pointsEqual(pStart, pEnd)) continue;

            const aIn = isInsideStrict(a, win);
            const bIn = isInsideStrict(b, win);

            if (!aIn) {
                hasIntersections = true;
                const sNode = { x: pStart.x, y: pStart.y, isInter: true, type: "entry", link: null, visited: false };
                const cNode = { x: pStart.x, y: pStart.y, s: perimeterParam(pStart, win), isInter: true, type: "entry", link: sNode };
                sNode.link = cNode;
                subjNodes.push(sNode);
                clipNodes.push(cNode);
            }

            if (!bIn) {
                hasIntersections = true;
                const sNode = { x: pEnd.x, y: pEnd.y, isInter: true, type: "exit", link: null, visited: false };
                const cNode = { x: pEnd.x, y: pEnd.y, s: perimeterParam(pEnd, win), isInter: true, type: "exit", link: sNode };
                sNode.link = cNode;
                subjNodes.push(sNode);
                clipNodes.push(cNode);
            }
        }

        if (!hasIntersections) {
            if (subject.every(pt => isInsideLoose(pt, win))) {
                return [subject];
            }
            const center = { x: (win.xmin + win.xmax) * 0.5, y: (win.ymin + win.ymax) * 0.5 };
            if (pointInRing(center, subject)) {
                return isHole ? [] : [winRing];
            }
            return [];
        }

        clipNodes.sort((u, v) => {
            if (Math.abs(u.s - v.s) > EPS) return u.s - v.s;
            if (u.isInter !== v.isInter) return u.isInter ? 1 : -1;
            return u.type === "exit" ? -1 : 1;
        });

        for (let i = 0; i < subjNodes.length; i++) subjNodes[i].idx = i;
        for (let i = 0; i < clipNodes.length; i++) clipNodes[i].idx = i;

        const results = [];

        for (const startNode of subjNodes) {
            if (!startNode.isInter || startNode.type !== "entry" || startNode.visited) continue;

            const poly = [];
            let curr = startNode;
            let onSubject = true;
            let guard = 0;
            const maxSteps = (subjNodes.length + clipNodes.length) * 2 + 10;

            while (guard++ < maxSteps) {
                if (poly.length === 0 || !pointsEqual(poly[poly.length - 1], curr)) {
                    poly.push({ x: curr.x, y: curr.y });
                }

                if (onSubject) {
                    curr.visited = true;
                    const nextIdx = (curr.idx + 1) % subjNodes.length;
                    curr = subjNodes[nextIdx];
                    if (curr.isInter && curr.type === "exit") {
                        if (!pointsEqual(poly[poly.length - 1], curr)) {
                            poly.push({ x: curr.x, y: curr.y });
                        }
                        curr = curr.link;
                        onSubject = false;
                    }
                } else {
                    const nextIdx = (curr.idx + 1) % clipNodes.length;
                    curr = clipNodes[nextIdx];
                    if (curr.isInter && curr.type === "entry") {
                        curr = curr.link;
                        onSubject = true;
                        if (curr === startNode) break;
                    }
                }

                if (onSubject && curr === startNode) break;
            }

            if (poly.length > 1 && pointsEqual(poly[0], poly[poly.length - 1])) {
                poly.pop();
            }

            if (poly.length >= 3 && Math.abs(signedArea(poly)) > EPS) {
                results.push(poly);
            }
        }

        return results;
    }

    function weilerAtherton(polygons, win) {
        if (!polygons || polygons.length === 0) return [];
        const output = [];
        for (let i = 0; i < polygons.length; i++) {
            const isHole = i > 0;
            const clipped = weilerAthertonSingleRing(polygons[i], win, isHole);
            for (const ring of clipped) {
                output.push(ring);
            }
        }
        return output;
    }

    return {
        liangBarsky,
        sutherlandCohen,
        weilerAtherton
    };
})();