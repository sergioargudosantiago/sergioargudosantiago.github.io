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

// Las figuras van junto al HTML de cada tema: en el libro, ruta absoluta.
function resolverRutas(html, baseUrl) {
    return html.replace(/\bsrc="([^"]+)"/g, (todo, src) =>
        /^(?:[a-z]+:|\/)/i.test(src) ? todo : `src="${baseUrl}${src}"`);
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

module.exports = { maquetar, prefijarIds, resolverRutas, piezasLibro };
