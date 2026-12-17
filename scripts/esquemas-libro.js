#!/usr/bin/env node
'use strict';

/**
 * Libro de esquemas: un PDF por ejercicio y otro con todos, para imprimir a doble
 * cara. Portada, nota, índice con páginas y enlaces, una portadilla por parte del
 * programa y los esquemas, cada pieza en página impar. Ver
 * docs/superpowers/specs/2026-12-17-libro-esquemas-design.md.
 *
 *   npm run esquemas:libro                    los cuatro, en public/temas/libro/
 *   npm run esquemas:libro -- 3               solo el del ejercicio 3 (1, 3, 5 o completo)
 *   npm run esquemas:libro -- --previa 3      en review/libro/, sin tocar la web
 *
 * Entran los esquemas con fecha en temas/actualizado.json (los publicados). Se
 * cuentan antes las páginas de cada pieza imprimiéndola sola con el CSS del libro,
 * se reparten las blancas y, al final, se comprueba que el PDF tiene las páginas
 * calculadas: si no, no se escribe.
 *
 * Necesita Playwright con Chromium (ver scripts/esquemas-pdf.js). CHROMIUM=<ruta>
 * usa un Chromium ya instalado.
 */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { escapeHTML } = require('./lib/markdown');
const { sinPuntoFinal } = require('./lib/enunciado');
const { maquetar, prefijarIds, resolverRutas, piezasLibro, bloqueDescargas, espaciarRotulos } = require('./lib/libro');
const { SITIO } = require('./lib/sitemap');
const { analizar, htmlCuerpo, ESTILOS, leerPrograma, fechaEnLetra, dosCifras, cadenaCSS, recortar, hojaTema } = require('./generar-esquemas');

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) {
    console.error('Falta Playwright. Instálalo con:\n  npm install --no-save playwright && npx playwright install chromium');
    process.exit(1);
}

const RAIZ = path.resolve(__dirname, '..');
const PREVIA = process.argv.includes('--previa');
const SALIDA = PREVIA ? path.join(RAIZ, 'review', 'libro') : path.join(RAIZ, 'public', 'temas', 'libro');
const TMP = path.join(RAIZ, 'review', 'libro', 'tmp');
const CORREO = 'sergioargudoweb@gmail.com';
const LIBROS = {
    'ejercicio-1': { ejercicios: [1], fichero: 'esquemas-soivre-ejercicio-1.pdf' },
    'ejercicio-3': { ejercicios: [3], fichero: 'esquemas-soivre-ejercicio-3.pdf' },
    'ejercicio-5': { ejercicios: [5], fichero: 'esquemas-soivre-ejercicio-5.pdf' },
    completo: { ejercicios: [1, 3, 5], fichero: 'esquemas-soivre-completo.pdf' },
};
const pedido = process.argv.slice(2).find(a => /^(1|3|5|completo)$/.test(a));
const CLAVES = pedido ? [pedido === 'completo' ? 'completo' : `ejercicio-${pedido}`] : Object.keys(LIBROS);

const contarPaginas = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;

// --- CSS del libro -----------------------------------------------------------

// El @page de los esquemas sueltos pone «N / total» abajo a la derecha: aquí manda
// el del libro (márgenes de doble cara y número en el borde exterior).
const estilosTema = ESTILOS
    .replace(/@page \{[\s\S]*?\n\}\n/, '')
    // Para los marcadores del PDF: parte (h1) > tema (h2) > apartado (h3).
    .replace(/\bh4\.sub\b/g, 'h5.sub')
    .replace(/\bh1\b/g, 'h2.t1');

const PIE = "font-family: 'IBM Plex Mono', monospace; font-size: 8.5pt; color: #4A5546;";
const PIE_TEMA = "font-family: 'Public Sans', sans-serif; font-size: 8.5pt; color: #4A5546;";
const CSS_LIBRO = `
@page { size: A4; margin: 14mm 12.5mm 15mm; }
@page :right { margin-left: 20mm; margin-right: 12.5mm;
  @bottom-right { content: "sergioargudo.es · " counter(page); ${PIE} }
  @bottom-left { content: none; } }
@page :left { margin-left: 12.5mm; margin-right: 20mm;
  @bottom-left { content: "sergioargudo.es · " counter(page); ${PIE} }
  @bottom-right { content: none; } }
@page portada { @bottom-left { content: none; } @bottom-right { content: none; } }
@page blanca { @bottom-left { content: none; } @bottom-right { content: none; } }
@page portadilla { @bottom-left { content: none; } @bottom-right { content: none; } }
.pieza, .blanca { break-before: page; }
.pieza:first-child { break-before: auto; }
.blanca { page: blanca; height: 1px; }
/* Marca de fin de documento (ver imprimir): sin caja, para no forzar página. */
#fin-libro { display: none; }
.portada { page: portada; }
.nota-libro, .blanca { page: blanca; }
.indice-libro { page: indice; }
.portadilla { page: portadilla; }

/* Portada, con la marca de las cabeceras de los esquemas */
.portada { height: 266mm; display: flex; flex-direction: column; }
.portada .panel { background: #3B4533; color: #FFFFFF; padding: 22mm 16mm 18mm; display: flex; flex-direction: column; gap: 14mm; }
.portada .marca-hoja { color: #C2D9C2; font-size: 12px; }
.portada .sello-grande { align-self: flex-start; background: #1F2A1D; color: #FFFFFF; padding: 14px 28px 10px; box-shadow: 8px 8px 0 #A8862F; display: flex; flex-direction: column; align-items: center; }
.portada .sello-grande span { font-family: Orbitron, sans-serif; font-weight: 700; font-size: 13px; letter-spacing: .18em; color: #E0C46B; }
.portada .sello-grande b { font-family: Orbitron, sans-serif; font-weight: 800; font-size: 64px; line-height: 1.05; }
.portada .titulo { font-family: Newsreader, Georgia, serif; font-weight: 600; font-size: 44px; line-height: 1.08; margin: 0; text-wrap: balance; }
.portada .partes { font-size: 15px; line-height: 1.45; color: #C2D9C2; margin: 0; }
.portada .datos { margin-top: auto; padding: 0 16mm 6mm; display: flex; justify-content: space-between; align-items: flex-end; font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #4A5546; }
.portada .datos b { display: block; font-family: 'Public Sans', sans-serif; font-size: 15px; color: #1F2A1D; margin-bottom: 2px; }

/* Dorso de la portada: la nota aclaratoria, abajo */
.nota-libro { height: 266mm; display: flex; flex-direction: column; justify-content: flex-end; }
.nota-libro p { margin: 0; font-size: 11.5px; line-height: 1.5; max-width: 130mm; color: #1F2A1D; }

/* Índice */
.indice-libro h1 { font-family: Orbitron, sans-serif; font-weight: 800; font-size: 22px; letter-spacing: .12em; color: #3B4533; margin: 0 0 8mm; }
.indice-libro .ej { font-family: Orbitron, sans-serif; font-weight: 700; font-size: 13px; letter-spacing: .14em; color: #FFFFFF; background: #3B4533; padding: 5px 10px; margin: 7mm 0 3mm; break-after: avoid; }
.indice-libro .ej:first-of-type { margin-top: 0; }
.indice-libro .parte { font-family: Newsreader, Georgia, serif; font-weight: 600; font-size: 16px; margin: 5mm 0 2mm; padding-bottom: 3px; border-bottom: 2px solid #3B4533; break-after: avoid; }
.indice-libro .parte .l { font-family: Orbitron, sans-serif; font-size: 12px; color: #A8862F; margin-right: 6px; }
.indice-libro .fila { display: flex; align-items: baseline; gap: 6px; text-decoration: none; color: #1F2A1D; font-size: 11px; line-height: 1.35; padding: 2px 0; break-inside: avoid; }
.indice-libro .fila .n { font-family: 'IBM Plex Mono', monospace; font-weight: 600; color: #3B4533; min-width: 22px; }
.indice-libro .fila .t { flex: 0 1 auto; }
.indice-libro .fila .guia { flex: 1 1 auto; border-bottom: 1px dotted #9AA494; transform: translateY(-3px); min-width: 12px; }
.indice-libro .fila .pg { font-family: 'IBM Plex Mono', monospace; font-weight: 600; min-width: 26px; text-align: right; }

/* Portadilla de cada parte */
.portadilla { height: 266mm; display: flex; flex-direction: column; justify-content: center; gap: 8mm; }
/* El rótulo va dentro del h1 para que el marcador del PDF diga ejercicio y parte. */
.portadilla h1 { display: flex; flex-direction: column; gap: 8mm; margin: 0; font-weight: normal; }
.portadilla .rotulo { font-family: Orbitron, sans-serif; font-weight: 700; font-size: 14px; letter-spacing: .18em; color: #3B4533; }
.portadilla .tit { font-family: Newsreader, Georgia, serif; font-weight: 600; font-size: 38px; line-height: 1.1; padding-left: 6mm; border-left: 6px solid #E0C46B; text-wrap: balance; }
.portadilla ol { list-style: none; margin: 0; padding: 0; columns: 2; column-gap: 10mm; font-size: 11px; line-height: 1.45; }
.portadilla li { break-inside: avoid; margin-bottom: 2px; }
.portadilla li b { font-family: 'IBM Plex Mono', monospace; color: #3B4533; margin-right: 6px; }
`;

function documento(cuerpo, paginasTema = '') {
    const fuentes = pathToFileURL(path.join(RAIZ, 'css', 'fuentes.css')).href;
    return `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8">
<link rel="stylesheet" href="${fuentes}">
<style>${estilosTema}${CSS_LIBRO}${paginasTema}</style>
</head><body>
${cuerpo}
<div id="fin-libro"></div>
</body></html>`;
}

// --- Piezas -------------------------------------------------------------------

function temaHtml(oficial, fechas, ej, n) {
    const nn = dosCifras(n);
    const md = fs.readFileSync(path.join(RAIZ, 'temas', `ejercicio-${ej}`, `tema-${nn}.md`), 'utf8');
    const { html, indice } = htmlCuerpo(analizar(md));
    const enunciado = oficial.enunciados[ej][n];
    let hoja = hojaTema({ ejercicio: ej, numero: n, enunciado, cuerpo: html, indice, actualizado: fechas[`ejercicio-${ej}-${nn}`] });
    hoja = hoja
        .replace(/<h5\b/g, '<h6').replace(/<\/h5>/g, '</h6>')
        .replace(/<h4\b/g, '<h5').replace(/<\/h4>/g, '</h5>')
        .replace(/<h3\b/g, '<h4').replace(/<\/h3>/g, '</h4>')
        .replace(/<h2\b/g, '<h3').replace(/<\/h2>/g, '</h3>')
        .replace(/<h1 class="/g, '<h2 class="t1 ').replace(/<h1>/g, '<h2 class="t1">').replace(/<\/h1>/g, '</h2>');
    hoja = espaciarRotulos(prefijarIds(hoja, `e${ej}t${nn}`));
    hoja = resolverRutas(hoja, pathToFileURL(path.join(RAIZ, 'public', 'temas', `ejercicio-${ej}`)).href + '/', `${SITIO}/public/temas/ejercicio-${ej}/`);
    const nombrePagina = `tema-${ej}-${nn}`;
    const pie = cadenaCSS(`Esquema · ${recortar(`Tema ${n}. ${sinPuntoFinal(enunciado.titulo)}`, 88)}`);
    const css = `@page ${nombrePagina}:right { @bottom-left { content: "${pie}"; ${PIE_TEMA} } }
@page ${nombrePagina}:left { @bottom-right { content: "${pie}"; ${PIE_TEMA} } }
`;
    return {
        css,
        html: `<section class="pieza tema hoja" style="page: ${nombrePagina}" id="e${ej}t${nn}">\n${hoja}</section>`,
    };
}

function portadaHtml(libro, programa, actualizado, nTemas) {
    const { ejercicios } = libro;
    const rotulo = ejercicios.length === 1 ? 'EJERCICIO' : 'EJERCICIOS';
    const numero = ejercicios.length === 1 ? ejercicios[0] : '1 · 3 · 5';
    const partes = ejercicios.length === 1
        ? programa.ejercicios[ejercicios[0]].partes.map(p => escapeHTML(p.titulo)).join(' · ')
        : 'Ejercicios 1, 3 y 5 de la oposición, con todos sus temas';
    return `<section class="pieza portada">
  <div class="panel">
    <div class="marca-hoja">SERGIO ARGUDO · ESQUEMAS SOIVRE</div>
    <div class="sello-grande"><span>${rotulo}</span><b>${numero}</b></div>
    <h1 class="titulo">Esquemas del temario de Inspectores del SOIVRE</h1>
    <p class="partes">${partes}</p>
  </div>
  <div class="datos">
    <div><b>${nTemas} esquemas</b>Actualizado el ${fechaEnLetra(actualizado)}</div>
    <div>sergioargudo.es</div>
  </div>
</section>`;
}

const NOTA = `<section class="pieza nota-libro">
  <p><strong>Nota aclaratoria.</strong> Estos esquemas no incluyen toda la información necesaria para preparar y aprobar la oposición y pueden contener errores. Si detectas alguno o crees que hay algún contenido que convendría corregir, matizar, añadir o retirar, estaré encantado de que me escribas a ${CORREO}.</p>
</section>`;

// `paginas`: clave del tema → página. Sin ella (primera pasada), «000».
function indiceHtml(libro, partes, oficial, paginas) {
    let html = '<section class="pieza indice-libro">\n  <h1>ÍNDICE</h1>\n';
    let ejActual = null;
    for (const { ejercicio, parte, temas } of partes) {
        if (libro.ejercicios.length > 1 && ejercicio !== ejActual) {
            html += `  <div class="ej">EJERCICIO ${ejercicio}</div>\n`;
            ejActual = ejercicio;
        }
        // div y no h2: las partes ya tienen su marcador en la portadilla.
        html += `  <div class="parte"><span class="l">${parte.letra}</span>${escapeHTML(parte.titulo)}</div>\n`;
        for (const n of temas) {
            const clave = `e${ejercicio}t${dosCifras(n)}`;
            const pg = paginas ? paginas[clave] : '000';
            html += `  <a class="fila" href="#${clave}"><span class="n">${n}</span><span class="t">${escapeHTML(sinPuntoFinal(oficial.enunciados[ejercicio][n].titulo))}</span><span class="guia"></span><span class="pg">${pg}</span></a>\n`;
        }
    }
    return html + '</section>';
}

function portadillaHtml({ ejercicio, parte, temas }, oficial) {
    const lista = temas.map(n => `<li><b>${n}</b>${escapeHTML(sinPuntoFinal(oficial.enunciados[ejercicio][n].titulo))}</li>`).join('');
    return `<section class="pieza portadilla">
  <h1><span class="rotulo">EJERCICIO ${ejercicio} · PARTE ${parte.letra}&nbsp;</span><span class="tit">${escapeHTML(parte.titulo)}</span></h1>
  <ol>${lista}</ol>
</section>`;
}

// --- Impresión ----------------------------------------------------------------

async function imprimir(pagina, html, opciones = {}) {
    fs.mkdirSync(TMP, { recursive: true });
    const f = path.join(TMP, 'pieza.html');
    fs.writeFileSync(f, html);
    await pagina.goto(pathToFileURL(f).href, { waitUntil: 'networkidle' });
    // Con un HTML largo (el libro completo, unos 3 MB), goto vuelve antes de que el
    // navegador lo haya leído entero y el PDF saldría cortado: se espera a la marca
    // que cierra el documento.
    await pagina.waitForFunction(() => document.readyState === 'complete' && document.getElementById('fin-libro'), null, { timeout: 120000 });
    await pagina.evaluate(() => document.fonts.ready);
    return pagina.pdf({ preferCSSPageSize: true, printBackground: true, ...opciones });
}

// Enlaces de descarga de esquemas.html, con las páginas y el peso de cada libro.
function actualizarDescargas(libros) {
    const ruta = path.join(RAIZ, 'esquemas.html');
    const original = fs.readFileSync(ruta, 'utf8');
    const crlf = original.includes('\r\n');
    const html = original.replace(/\r\n/g, '\n');
    const re = /( *)<!-- libro:inicio -->[\s\S]*?<!-- libro:fin -->/;
    if (!re.test(html)) { console.warn('  aviso: esquemas.html sin las marcas libro:inicio/fin'); return; }
    const nuevo = html.replace(re, (_, sp) => `${sp}<!-- libro:inicio -->\n${bloqueDescargas(libros, sp)}\n${sp}<!-- libro:fin -->`);
    fs.writeFileSync(ruta, crlf ? nuevo.replace(/\n/g, '\r\n') : nuevo);
}

async function main() {
    const oficial = leerPrograma();
    const fechas = JSON.parse(fs.readFileSync(path.join(RAIZ, 'temas', 'actualizado.json'), 'utf8'));
    const navegador = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
    const pagina = await navegador.newPage();
    const cacheTemas = new Map(); // clave → { html, css, paginas }
    const resumen = {};
    try {
        for (const clave of CLAVES) {
            const libro = LIBROS[clave];
            const partes = piezasLibro(libro.ejercicios, oficial.programa, fechas);
            const nTemas = partes.reduce((s, p) => s + p.temas.length, 0);
            const actualizado = partes.flatMap(p => p.temas.map(n => fechas[`ejercicio-${p.ejercicio}-${dosCifras(n)}`])).sort().pop();

            // Primera pasada: páginas de cada pieza, impresa sola con el CSS del libro.
            const piezas = [];
            const medir = async (claveP, html, impar, css = '') => {
                const paginas = contarPaginas(await imprimir(pagina, documento(html, css)));
                piezas.push({ clave: claveP, paginas, impar, html, css });
            };
            await medir('portada', portadaHtml(libro, oficial.programa, actualizado, nTemas), true);
            await medir('nota', NOTA, false);
            await medir('indice', indiceHtml(libro, partes, oficial, null), true);
            for (const p of partes) {
                await medir(`portadilla-${p.ejercicio}-${p.parte.letra}`, portadillaHtml(p, oficial), true);
                for (const n of p.temas) {
                    const k = `e${p.ejercicio}t${dosCifras(n)}`;
                    if (!cacheTemas.has(k)) {
                        const t = temaHtml(oficial, fechas, p.ejercicio, n);
                        t.paginas = contarPaginas(await imprimir(pagina, documento(t.html, t.css)));
                        cacheTemas.set(k, t);
                    }
                    const t = cacheTemas.get(k);
                    piezas.push({ clave: k, paginas: t.paginas, impar: true, html: t.html, css: t.css });
                }
            }

            // Reparto de páginas y blancas; el índice ya con los números.
            const maqueta = maquetar(piezas);
            const paginasTema = Object.fromEntries(maqueta.piezas.filter(p => /^e\dt\d\d$/.test(p.clave)).map(p => [p.clave, p.inicio]));
            piezas.find(p => p.clave === 'indice').html = indiceHtml(libro, partes, oficial, paginasTema);
            const cuerpo = maqueta.piezas.map((m, i) => '<div class="blanca"></div>\n'.repeat(m.blancasAntes) + piezas[i].html).join('\n');
            const pdf = await imprimir(pagina, documento(cuerpo, piezas.map(p => p.css).join('')), { outline: true, tagged: true });
            const total = contarPaginas(pdf);
            if (total !== maqueta.total) {
                // Se guarda aparte, fuera de la web, para ver qué ha pasado.
                fs.mkdirSync(path.join(RAIZ, 'review', 'libro'), { recursive: true });
                fs.writeFileSync(path.join(RAIZ, 'review', 'libro', libro.fichero.replace('.pdf', '.descartado.pdf')), pdf);
                fs.copyFileSync(path.join(TMP, 'pieza.html'), path.join(RAIZ, 'review', 'libro', libro.fichero.replace('.pdf', '.descartado.html')));
                throw new Error(`${libro.fichero}: el PDF tiene ${total} páginas y la maqueta calcula ${maqueta.total}. No se escribe.`);
            }
            fs.mkdirSync(SALIDA, { recursive: true });
            fs.writeFileSync(path.join(SALIDA, libro.fichero), pdf);
            resumen[clave] = { fichero: libro.fichero, temas: nTemas, paginas: total, bytes: pdf.length, actualizado };
            console.log(`  · ${libro.fichero}: ${nTemas} esquemas, ${total} páginas, ${(pdf.length / 1048576).toFixed(1)} MB`);
        }
    } finally {
        await navegador.close();
        fs.rmSync(TMP, { recursive: true, force: true });
    }
    if (!PREVIA) {
        const ruta = path.join(SALIDA, 'libros.json');
        const previo = fs.existsSync(ruta) ? JSON.parse(fs.readFileSync(ruta, 'utf8')) : {};
        const libros = { ...previo, ...resumen };
        fs.writeFileSync(ruta, JSON.stringify(libros, null, 2) + '\n');
        actualizarDescargas(libros);
    }
    console.log(`${Object.keys(resumen).length} libro(s) en ${path.relative(RAIZ, SALIDA)}/.`);
}

main().catch(e => { console.error(e.message); process.exit(1); });
