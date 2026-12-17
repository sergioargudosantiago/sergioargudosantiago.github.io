const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { maquetar, prefijarIds, resolverRutas, piezasLibro } = require('./libro');
const PROGRAMA = require(path.join(__dirname, '..', '..', 'temas', 'programa.json'));

test('maquetar mete blancas para que cada pieza impar empiece en página impar', () => {
    const r = maquetar([
        { clave: 'portada', paginas: 1, impar: true },
        { clave: 'nota', paginas: 1, impar: false },
        { clave: 'indice', paginas: 2, impar: true },
        { clave: 'portadilla', paginas: 1, impar: true },
        { clave: 'tema-a', paginas: 4, impar: true },
        { clave: 'tema-b', paginas: 3, impar: true },
    ]);
    assert.deepStrictEqual(r.piezas.map(p => p.inicio), [1, 2, 3, 5, 7, 11]);
    assert.deepStrictEqual(r.piezas.map(p => p.blancasAntes), [0, 0, 0, 0, 1, 0]);
    assert.strictEqual(r.total, 13);
});

test('maquetar: tras un tema de 3 páginas el siguiente empieza en impar', () => {
    const r = maquetar([
        { clave: 'a', paginas: 3, impar: true },
        { clave: 'b', paginas: 2, impar: true },
    ]);
    assert.strictEqual(r.piezas[1].blancasAntes, 1);
    assert.strictEqual(r.piezas[1].inicio, 5);
    assert.strictEqual(r.total, 6);
});

test('prefijarIds da a cada tema sus propios id y enlaces internos', () => {
    const html = prefijarIds('<h2 id="apartado-1"></h2><a href="#apartado-1">x</a><a href="https://a.es/#b">y</a>', 'e3t47');
    assert.match(html, /id="e3t47-apartado-1"/);
    assert.match(html, /href="#e3t47-apartado-1"/);
    assert.match(html, /href="https:\/\/a\.es\/#b"/);
});

test('resolverRutas solo cambia las rutas relativas', () => {
    const html = resolverRutas('<img src="tema-39-organigrama.png"><img src="https://x/y.png">', 'file:///C:/w/public/temas/ejercicio-3/');
    assert.strictEqual(html, '<img src="file:///C:/w/public/temas/ejercicio-3/tema-39-organigrama.png"><img src="https://x/y.png">');
});

test('piezasLibro solo incluye temas con fecha y omite partes vacías', () => {
    const partes = piezasLibro([3], PROGRAMA, { 'ejercicio-3-47': '2026-10-21' });
    assert.strictEqual(partes.length, 1);
    assert.strictEqual(partes[0].ejercicio, 3);
    assert.strictEqual(partes[0].parte.letra, 'B');
    assert.deepStrictEqual(partes[0].temas, [47]);
});
