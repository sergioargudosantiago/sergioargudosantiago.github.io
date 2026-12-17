const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { maquetar, prefijarIds, resolverRutas, piezasLibro, bloqueDescargas, espaciarRotulos } = require('./libro');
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
    const html = resolverRutas('<img src="tema-39-organigrama.png"><img src="https://x/y.png">', 'file:///C:/w/public/temas/ejercicio-3/', 'https://sergioargudo.es/public/temas/ejercicio-3/');
    assert.strictEqual(html, '<img src="file:///C:/w/public/temas/ejercicio-3/tema-39-organigrama.png"><img src="https://x/y.png">');
});

test('resolverRutas lleva los enlaces relativos (figuras) a la web, nunca a una ruta local', () => {
    const html = resolverRutas('<a href="tema-39-organigrama.png"><img src="tema-39-organigrama.png"></a><a href="#e3t39-apartado-1">x</a><a href="https://a.es/">y</a>',
        'file:///C:/w/public/temas/ejercicio-3/', 'https://sergioargudo.es/public/temas/ejercicio-3/');
    assert.match(html, /<a href="https:\/\/sergioargudo\.es\/public\/temas\/ejercicio-3\/tema-39-organigrama\.png">/);
    assert.match(html, /href="#e3t39-apartado-1"/);
    assert.match(html, /href="https:\/\/a\.es\/"/);
    assert.doesNotMatch(html, /href="file:/);
});

test('espaciarRotulos separa el número del título para que los marcadores no salgan pegados', () => {
    const html = espaciarRotulos('<h3 class="sec" id="x"><span class="n">01</span><span class="t">INTRODUCCIÓN</span></h3><h4 class="sub"><span>2.1</span>Evolución</h4>');
    // Espacio duro: Chromium descarta el normal entre elementos flex al hacer los marcadores.
    assert.match(html, /<span class="n">01<\/span><span class="t">&nbsp;INTRODUCCIÓN/);
    assert.match(html, /<span>2\.1<\/span>&nbsp;Evolución/);
});

test('piezasLibro solo incluye temas con fecha y omite partes vacías', () => {
    const partes = piezasLibro([3], PROGRAMA, { 'ejercicio-3-47': '2026-10-21' });
    assert.strictEqual(partes.length, 1);
    assert.strictEqual(partes[0].ejercicio, 3);
    assert.strictEqual(partes[0].parte.letra, 'B');
    assert.deepStrictEqual(partes[0].temas, [47]);
});

test('bloqueDescargas: una tarjeta por libro, en orden, con ver en línea y descargar', () => {
    const html = bloqueDescargas({
        completo: { fichero: 'esquemas-soivre-completo.pdf', temas: 159, paginas: 703, bytes: 27886059, actualizado: '2026-10-27' },
        'ejercicio-1': { fichero: 'esquemas-soivre-ejercicio-1.pdf', temas: 55, paginas: 241, bytes: 8478950, actualizado: '2026-10-19' },
    }, '    ');
    // Alternan verde y blanca, como la fila de ejercicios.
    const tarjetas = html.match(/<div class="t-ejercicio t-libro[^"]*">/g) || [];
    assert.deepStrictEqual(tarjetas, ['<div class="t-ejercicio t-libro">', '<div class="t-ejercicio t-libro t-libro-claro">']);
    assert.ok(html.indexOf('ejercicio-1.pdf') < html.indexOf('completo.pdf'), 'el completo va al final');
    assert.match(html, /<span class="t-rotulo">Ejercicio 1<\/span>/);
    assert.match(html, /<span class="t-rotulo">Todos<\/span>/);
    assert.match(html, /55 esquemas · actualizado el 19 de octubre de 2026/);
    assert.match(html, /<span class="t-estado">241 págs\. · 8,1 MB<\/span>/);
    // Ver en línea: abre el PDF en otra pestaña, sin forzar la descarga.
    assert.match(html, /<a class="t-libro-ver" href="public\/temas\/libro\/esquemas-soivre-ejercicio-1\.pdf" target="_blank" rel="noopener" data-goatcounter-click="libro: public\/temas\/libro\/esquemas-soivre-ejercicio-1\.pdf"/);
    assert.match(html, /<a class="t-libro-pdf" href="public\/temas\/libro\/esquemas-soivre-completo\.pdf" download data-goatcounter-click="descarga: public\/temas\/libro\/esquemas-soivre-completo\.pdf"/);
    assert.ok(html.split('\n').every(l => l === '' || l.startsWith('    ')), 'respeta la sangría');
});
