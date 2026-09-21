// Event sourcing series — interactive architecture diagram (page-scoped)
document.addEventListener('DOMContentLoaded', function () {
    var SVG_NS = 'http://www.w3.org/2000/svg';
    var nodes = document.querySelectorAll('.esd [data-stage]');

    /* ---------------------------------------------------------------- */
    /* Architecture edges                                                */
    /* ---------------------------------------------------------------- */
    function drawArchEdges() {
        var container = document.querySelector('[data-arch]');
        var svg = document.querySelector('[data-arch-edges]');
        var configEl = document.querySelector('[data-arch-config]');
        if (!container || !svg || !configEl) {
            return;
        }

        var config;
        try {
            config = JSON.parse(configEl.textContent);
        } catch (e) {
            return;
        }

        var cRect = container.getBoundingClientRect();
        var width = cRect.width;
        var height = cRect.height;
        if (!width || !height) {
            return;
        }

        while (svg.firstChild) {
            svg.removeChild(svg.firstChild);
        }
        svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);

        var defs = document.createElementNS(SVG_NS, 'defs');
        var marker = document.createElementNS(SVG_NS, 'marker');
        marker.setAttribute('id', 'esd-arch-arrowhead');
        marker.setAttribute('viewBox', '0 0 10 10');
        marker.setAttribute('refX', '8');
        marker.setAttribute('refY', '5');
        marker.setAttribute('markerWidth', '6');
        marker.setAttribute('markerHeight', '6');
        marker.setAttribute('orient', 'auto-start-reverse');
        var markerPath = document.createElementNS(SVG_NS, 'path');
        markerPath.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
        markerPath.setAttribute('class', 'esd-arch-arrowhead');
        marker.appendChild(markerPath);
        defs.appendChild(marker);
        svg.appendChild(defs);

        function nodeBox(id) {
            var el = container.querySelector('[data-stage="' + id + '"]');
            if (!el) {
                return null;
            }
            var r = el.getBoundingClientRect();
            return {
                cx: r.left - cRect.left + r.width / 2,
                cy: r.top - cRect.top + r.height / 2,
                hw: r.width / 2,
                hh: r.height / 2
            };
        }

        function borderPoint(box, towardX, towardY) {
            var dx = towardX - box.cx;
            var dy = towardY - box.cy;
            if (!dx && !dy) {
                return { x: box.cx, y: box.cy };
            }
            var scale = Math.min(
                box.hw / Math.abs(dx || 1e-9),
                box.hh / Math.abs(dy || 1e-9)
            );
            return { x: box.cx + dx * scale, y: box.cy + dy * scale };
        }

        (config.edges || []).forEach(function (edge) {
            var from = nodeBox(edge.from);
            var to = nodeBox(edge.to);
            if (!from || !to) {
                return;
            }

            var a = borderPoint(from, to.cx, to.cy);
            var b = borderPoint(to, from.cx, from.cy);

            var adx = b.x - a.x;
            var ady = b.y - a.y;
            var len = Math.sqrt(adx * adx + ady * ady) || 1;
            // Pull both ends inward, but never far enough to cross over.
            var pull = Math.min(6, len * 0.35);
            var p1 = { x: a.x + (adx / len) * pull, y: a.y + (ady / len) * pull };
            var p2 = { x: b.x - (adx / len) * pull, y: b.y - (ady / len) * pull };

            var dx = p2.x - p1.x;
            var dy = p2.y - p1.y;
            var curve = edge.curve || 0;
            var ctrlX = (p1.x + p2.x) / 2 + (-dy / len) * curve * len;
            var ctrlY = (p1.y + p2.y) / 2 + (dx / len) * curve * len;

            var path = document.createElementNS(SVG_NS, 'path');
            path.setAttribute('d', 'M ' + p1.x + ' ' + p1.y + ' Q ' + ctrlX + ' ' + ctrlY + ' ' + p2.x + ' ' + p2.y);
            path.setAttribute('class', 'esd-arch-arrow' + (edge.dashed ? ' esd-arch-arrow--dashed' : ''));
            path.setAttribute('marker-end', 'url(#esd-arch-arrowhead)');
            svg.appendChild(path);

            if (edge.label) {
                var labelX = 0.25 * p1.x + 0.5 * ctrlX + 0.25 * p2.x;
                var labelY = 0.25 * p1.y + 0.5 * ctrlY + 0.25 * p2.y;
                var text = document.createElementNS(SVG_NS, 'text');
                text.setAttribute('x', labelX);
                text.setAttribute('y', labelY);
                text.setAttribute('dy', '-4');
                text.setAttribute('text-anchor', 'middle');
                text.setAttribute('class', 'esd-arch-edge-label');
                text.textContent = edge.label;
                svg.appendChild(text);
            }
        });
    }

    var resizeTimer;
    window.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(drawArchEdges, 120);
    });
    window.addEventListener('load', drawArchEdges);

    /* ---------------------------------------------------------------- */
    /* Node click reveals the matching panel                              */
    /* ---------------------------------------------------------------- */
    nodes.forEach(function (node) {
        node.addEventListener('click', function () {
            var stage = node.dataset.stage;
            var wasActive = node.classList.contains('is-active');
            var view = node.closest('.esd');
            if (!view) {
                return;
            }

            view.querySelectorAll('[data-stage]').forEach(function (n) {
                n.classList.toggle('is-active', n === node && !wasActive);
            });

            view.querySelectorAll('.esd-detail__panel').forEach(function (panel) {
                panel.hidden = !(panel.dataset.panel === stage && !wasActive);
            });

            var hint = view.querySelector('[data-hint]');
            if (hint) {
                hint.hidden = !wasActive;
            }

            if (!wasActive) {
                var panel = view.querySelector('[data-panel="' + stage + '"]');
                if (panel && panel.scrollIntoView) {
                    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        });
    });

    drawArchEdges();
});
