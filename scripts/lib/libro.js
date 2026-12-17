'use strict';

/**
 * Piezas sin navegador del libro de esquemas (scripts/esquemas-libro.js): qué
 * página ocupa cada pieza al imprimir a doble cara y cómo se juntan los temas en
 * un solo HTML sin que choquen sus id ni se pierdan sus figuras.
 */

// Recorre las piezas en orden. Las marcadas `impar` empiezan en página impar
// (derecha): si les tocaría una par, antes va una blanca.
function maquetar(piezas) {
    let siguiente = 1;
    const salida = piezas.map(({ clave, paginas, impar }) => {
        const blancasAntes = impar && siguiente % 2 === 0 ? 1 : 0;
        const inicio = siguiente + blancasAntes;
        siguiente = inicio + paginas;
        return { clave, paginas, inicio, blancasAntes };
    });
    return { piezas: salida, total: siguiente - 1 };
}

// Todos los esquemas usan los mismos id (apartado-1…): en el libro cada tema
// lleva su prefijo, en los id y en los enlaces internos que apuntan a ellos.
function prefijarIds(html, prefijo) {
    return html
        .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefijo}-${id}"`)
        .replace(/\bhref="#([^"]+)"/g, (_, id) => `href="#${prefijo}-${id}"`);
}

// Las figuras van junto al HTML de cada tema. En el libro, la imagen se carga del
// disco (`baseSrc`) y el enlace que la envuelve apunta a la web (`baseHref`): una
// ruta local en el PDF publicado no abriría nada y enseñaría las carpetas del autor.
function resolverRutas(html, baseSrc, baseHref) {
    const absoluta = /^(?:[a-z]+:|\/|#)/i;
    return html
        .replace(/\bsrc="([^"]+)"/g, (todo, src) => absoluta.test(src) ? todo : `src="${baseSrc}${src}"`)
        .replace(/\bhref="([^"]+)"/g, (todo, href) => absoluta.test(href) ? todo : `href="${baseHref}${href}"`);
}

// Los marcadores del PDF salen del texto de los encabezados, y el número y el título
// van en elementos contiguos: quedaban «01INTRODUCCIÓN». Chromium descarta un espacio
// normal entre elementos flex, así que va un espacio duro al principio del título
// (en la página, unos 3 px más de sangría).
function espaciarRotulos(html) {
    return html
        .replace(/(<span class="n">[^<]*<\/span><span class="t">)/g, '$1&nbsp;')
        .replace(/(<h\d class="sub"[^>]*><span>[^<]*<\/span>)/g, '$1&nbsp;');
}

// Las partes del programa de cada ejercicio con los temas que entran en el libro:
// los que tienen fecha en temas/actualizado.json. Las partes sin temas no salen.
function piezasLibro(ejercicios, programa, fechas) {
    const partes = [];
    for (const ejercicio of ejercicios) {
        for (const { letra, titulo, desde, hasta } of programa.ejercicios[ejercicio].partes) {
            const temas = [];
            for (let n = desde; n <= hasta; n++) {
                if (fechas[`ejercicio-${ejercicio}-${String(n).padStart(2, '0')}`]) temas.push(n);
            }
            if (temas.length) partes.push({ ejercicio, parte: { letra, titulo, desde, hasta }, temas });
        }
    }
    return partes;
}

// Bloque de libros de esquemas.html (entre <!-- libro:inicio --> y <!-- libro:fin -->),
// desde public/temas/libro/libros.json: una tarjeta por libro, con el aspecto de las
// de los ejercicios, para verlo en otra pestaña o descargarlo. `sp`: sangría.
const ORDEN = [['ejercicio-1', 'Ejercicio 1'], ['ejercicio-3', 'Ejercicio 3'], ['ejercicio-5', 'Ejercicio 5'], ['completo', 'Todos']];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaEnLetra = (iso) => { const [a, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };

function bloqueDescargas(libros, sp) {
    // Alternan verde y blanca, como la fila de ejercicios de la misma página.
    const tarjetas = ORDEN.filter(([clave]) => libros[clave]).map(([clave, nombre], i) => {
        const { fichero, temas, paginas, bytes, actualizado } = libros[clave];
        const ruta = `public/temas/libro/${fichero}`;
        const mb = (bytes / 1048576).toFixed(1).replace('.', ',');
        const titulo = clave === 'completo' ? 'Libro con todos los esquemas' : `Libro de esquemas del ${nombre.toLowerCase()}`;
        return [
            `${sp}    <div class="t-ejercicio t-libro${i % 2 ? ' t-libro-claro' : ''}">`,
            `${sp}        <span class="t-rotulo">${nombre}</span>`,
            `${sp}        <span class="t-partes">${temas} esquemas · actualizado el ${fechaEnLetra(actualizado)}</span>`,
            `${sp}        <span class="t-estado">${paginas} págs. · ${mb} MB</span>`,
            `${sp}        <span class="t-libro-acciones">`,
            `${sp}            <a class="t-libro-ver" href="${ruta}" target="_blank" rel="noopener" data-goatcounter-click="libro: ${ruta}" data-goatcounter-title="${titulo}, en línea">Ver en línea</a>`,
            `${sp}            <a class="t-libro-pdf" href="${ruta}" download data-goatcounter-click="descarga: ${ruta}" data-goatcounter-title="${titulo}, en PDF">Descargar</a>`,
            `${sp}        </span>`,
            `${sp}    </div>`,
        ].join('\n');
    });
    return [
        `${sp}<h2 class="t-subtitulo">Todos los esquemas en un PDF</h2>`,
        `${sp}<p class="t-libro-txt">Un libro por ejercicio, o los tres juntos, con índice y marcadores. Cada tema empieza en página impar, para imprimirlo a doble cara.</p>`,
        `${sp}<section class="t-ejercicios" aria-label="Libros de esquemas en PDF">`,
        ...tarjetas,
        `${sp}</section>`,
    ].join('\n');
}

module.exports = { maquetar, prefijarIds, resolverRutas, piezasLibro, bloqueDescargas, espaciarRotulos };
