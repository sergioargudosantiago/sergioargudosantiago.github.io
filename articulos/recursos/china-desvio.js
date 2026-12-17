/**
 * Gráficos del artículo sobre China y los aranceles de EE. UU.
 * Lee data/articulos/china-desvio.json y pinta cada <div data-grafico="cn-*"> con js/graficos.js.
 * Cada región lleva su color de la familia paises de la paleta (las nuevas, en paleta-extra.json).
 */
(function () {
    'use strict';

    const RAIZ = new URL('../../', document.currentScript.src);

    const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const mesCorto = f => `${MESES[+f.slice(5, 7) - 1]}-${f.slice(2, 4)}`;
    const mesLargo = f => `${MESES[+f.slice(5, 7) - 1]}. ${f.slice(0, 4)}`;
    const dec1 = x => x.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const conSigno = x => (x > 0 ? '+' : x < 0 ? '−' : '') + dec1(Math.abs(x));

    const ID_COLOR = {
        'EE. UU.': 'eeuu', 'UE-27': 'ue27', 'España': 'espana', 'Alemania': 'alemania',
        'Francia': 'francia', 'Italia': 'italia', 'Países Bajos': 'paises-bajos', 'Vietnam': 'vietnam', 'Taiwán': 'taiwan',
        'Hong Kong': 'hong-kong', 'ASEAN': 'asean', 'Resto de Asia': 'resto-asia', 'Resto de Europa': 'resto-europa',
        'América Latina': 'america-latina', 'África': 'africa', 'Oriente Medio': 'oriente-medio'
    };
    const color = n => n === 'Total' ? '--c-tinta' : `--p-paises-${ID_COLOR[n] || 'resto'}`;
    const SERIES_G3 = ['Total', 'EE. UU.', 'Hong Kong', 'ASEAN', 'África', 'UE-27'];
    // Rótulo corto de cada hito sobre los índices (el texto largo va en el artículo)
    const HITOS = { '2025-04': 'Aranceles del 2 de abril', '2025-11': 'Tregua de Busan' };

    const lienzo = id => document.querySelector(`[data-grafico="${id}"]`);
    const figura = id => lienzo(id).closest('.art-fig');
    const alt = id => { const f = lienzo(id) && lienzo(id).closest('.art-figura'); return f ? f.dataset.alt : ''; };
    const hitos = x => Object.entries(HITOS).map(([f, texto], k) => ({ i: x.indexOf(f), principal: k === 0, texto })).filter(h => h.i >= 0);

    function fuentes(m) {
        return {
            china: `Fuente: ${m.fuentes.china}, hasta ${mesLargo(m.ultimo_mes)}.`,
            eurostat: `Fuente: ${m.fuentes.eurostat}, hasta ${mesLargo(m.ultimo_mes_eurostat)}.`,
            eeuu: `Fuente: ${m.fuentes.eeuu} y ${m.fuentes.china}, hasta ${mesLargo(m.ultimo_mes)}.`
        };
    }

    // Conmutador Exportaciones/Importaciones de una figura
    function conmutador(id, pintar) {
        const fig = figura(id);
        const titulo = fig.querySelector('[data-titulo-exportaciones]');
        fig.querySelectorAll('.art-conmutador button').forEach(b => b.addEventListener('click', () => {
            const flujo = b.dataset.flujo;
            fig.querySelectorAll('.art-conmutador button').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
            titulo.textContent = titulo.dataset[`titulo${flujo[0].toUpperCase()}${flujo.slice(1)}`];
            pintar(flujo);
        }));
        pintar('exportaciones');
    }

    // Nombres de rama cortos en G2: los largos pisan el porcentaje de la derecha
    const CORTO_RAMAS = { 'Abonos y minerales en bruto': 'Abonos y minerales', 'Aceites y grasas de origen animal': 'Grasas animales',
        'Aceites y grasas elaborados': 'Aceites elaborados', 'Carne y preparados de carne': 'Carne', 'Gas natural y manufacturado': 'Gas natural',
        'Juguetes, plásticos y otros': 'Juguetes y otros', 'Menas y desechos de metales': 'Menas y chatarra',
        'Ordenadores y máquinas de oficina': 'Ordenadores', 'Plásticos en formas primarias': 'Plásticos en bruto',
        'Prendas y accesorios de vestir': 'Ropa y accesorios', 'Productos animales y vegetales en bruto': 'Otros productos en bruto',
        'Productos medicinales y farmacéuticos': 'Farmacéuticos', 'Productos químicos orgánicos': 'Químicos orgánicos',
        'Semillas y frutos oleaginosos': 'Semillas oleaginosas', 'Telecomunicaciones y sonido': 'Telecomunicaciones',
        'Óptica, fotografía y relojes': 'Óptica y relojes' };

    // G1 y G2: ramas por región o por sección CUCI
    function ramas(id, datos, conColor) {
        conmutador(id, flujo => {
            const r = datos[flujo];
            const grupos = r.grupos.map(g => ({
                nombre: g.nombre, icono: g.icono || 'mundo', valor: g.valor,
                hijos: g.hijos.map(h => ({ nombre: CORTO_RAMAS[h.nombre] || h.nombre, valor: h.valor, cuota: 100 * h.valor / r.total, resto: !!h.resto,
                    color: h.resto ? '--p-paises-resto' : conColor ? color(g.nombre) : `--p-flujos-${flujo}` }))
            }));
            Graficos.ramas(lienzo(id), { origen: 'China', total: r.total, grupos, invertir: flujo === 'importaciones',
                color: `--p-flujos-${flujo}`, nombreValor: 'Miles de millones de dólares', cifras: 'grupo', titulo: alt(id) });
        });
    }

    function g3(d) {
        const ix = d.indices;
        const series = SERIES_G3.map(n => ({ nombre: n, color: color(n), destacar: n === 'Total' || n === 'EE. UU.',
            valores: ix.series.find(s => s.nombre === n).valores }));
        Graficos.indices(lienzo('cn-g3'), { x: ix.x, etiquetas: ix.x.map(mesCorto), series, hitos: hitos(ix.x), titulo: alt('cn-g3') });
    }

    function g4(d) {
        const v = d.valor_volumen;
        Graficos.indices(lienzo('cn-g4'), { x: v.x, etiquetas: v.x.map(mesCorto), hitos: hitos(v.x), titulo: alt('cn-g4'),
            series: [{ nombre: 'Valor', color: '--c-tinta', destacar: true, valores: v.valor },
                { nombre: 'Volumen', color: '--p-flujos-exportaciones', destacar: true, valores: v.volumen }] });
    }

    function g5(d) {
        const a = d.aportaciones;
        const filas = a.filas.map(f => ({
            nombre: f.nombre, valor: f.valor, destacar: f.nombre === 'EE. UU.',
            color: f.region ? color(f.region) : '--p-paises-resto',
            tip: [['Variación', conSigno(f.valor)], ['Antes', dec1(f.p0)], ['Últimos 12 meses', dec1(f.p1)], ['Región', f.region || '–']]
        }));
        const total = Math.round((a.total_p1 - a.total_p0) * 10) / 10;
        filas.push({ nombre: 'Total', valor: total, total: true,
            tip: [['Variación', conSigno(total)], ['Antes', dec1(a.total_p0)], ['Últimos 12 meses', dec1(a.total_p1)], ['Región', '–']] });
        Graficos.cascada(lienzo('cn-g5'), { filas, formatoValor: conSigno, titulo: alt('cn-g5') });
    }

    // Nombres de panel cortos: en cuatro columnas el nombre largo pisa el valor
    const CORTO_G6 = { 'Telecomunicaciones y sonido': 'Telecomunicación', 'Ordenadores y máquinas de oficina': 'Ordenadores',
        'Operaciones especiales': 'Op. especiales', 'Juguetes, plásticos y otros': 'Juguetes y otros',
        'Maquinaria eléctrica': 'Maq. eléctrica', 'Vehículos de carretera': 'Vehículos', 'Iluminación y sanitarios': 'Iluminación' };

    // Miniaturas: una división por panel, resto del mundo (línea gruesa) frente a EE. UU. (fina), base 100
    function g6(d) {
        const m = d.miniaturas, ult = a => a[a.length - 1];
        const paneles = m.paneles.map(p => ({
            nombre: CORTO_G6[p.nombre] || p.nombre, valores: p.resto, color: '--p-flujos-exportaciones', destacar: true,
            referencia: { nombre: 'EE. UU.', valores: p.eeuu, color: color('EE. UU.') },
            tip: [['Resto del mundo (índice)', dec1(ult(p.resto))], ['EE. UU. (índice)', dec1(ult(p.eeuu))],
                ['Variación resto del mundo', conSigno(p.sube_resto)], ['Variación EE. UU.', conSigno(p.cae_eeuu)]]
        }));
        Graficos.miniaturas(lienzo('cn-g6'), { x: m.x, paneles, titulo: alt('cn-g6') });
    }

    function g7(d) {
        const anual = d.ue.filter(r => /^\d{4}$/.test(r.periodo)).sort((a, b) => a.periodo.localeCompare(b.periodo));
        const filas = anual.concat([d.ue.find(r => r.periodo === 'Últimos 12 meses')]);
        Graficos.lineas(lienzo('cn-g7'), {
            x: filas.map(r => r.periodo === 'Últimos 12 meses' ? 'Últ. 12 m' : r.periodo),
            a: filas.map(r => r.exportaciones), b: filas.map(r => r.importaciones),
            nombres: ['Exportaciones de la UE', 'Importaciones de la UE'], colores: ['--p-flujos-exportaciones', '--p-flujos-importaciones'],
            unidad: 'miles de millones de euros', saldo: { color: '--p-paises-resto' }, titulo: alt('cn-g7')
        });
    }

    // Productos que más suben y más bajan en las importaciones españolas desde China
    function g8(d) {
        const dec2 = x => x.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const signo2 = x => (x > 0 ? '+' : x < 0 ? '−' : '') + dec2(Math.abs(x));
        const filas = d.espana_productos.map(s => ({ nombre: s.nombre, valor: s.dif, extra: dec2(s.p1),
            tip: [['Variación', signo2(s.dif)], ['Antes', dec2(s.p0)], ['Últimos 12 meses', dec2(s.p1)]] }));
        Graficos.barras(lienzo('cn-g8'), { filas, formatoValor: signo2, extraTitulo: 'Últimos 12 meses', titulo: alt('cn-g8') });
    }

    // Chips de memoria: qué parte del aumento de cada flujo explican y cuánto sube su valor por kilo
    function g10(d) {
        const pct = x => dec1(x) + '\u00a0%';
        const filas = d.chips.map(c => ({ nombre: c.nombre, valor: c.cuota, extra: '×' + dec1(c.por_kilo),
            tip: [['Parte del aumento', pct(c.cuota)], ['Aumento del flujo', dec1(c.aumento)], ['Aumento por chips de memoria', dec1(c.aumento_chips)],
                ['Valor por kilo', '×' + dec1(c.por_kilo)]] }));
        Graficos.barras(lienzo('cn-g10'), { filas, formatoValor: pct, extraTitulo: 'Valor por kilo', titulo: alt('cn-g10') });
    }

    // Datos espejo: variación de las importaciones de EE. UU. por país de origen (cascada, como G5)
    function g11(d) {
        const e = d.eeuu;
        const filas = e.filas.map(f => ({
            nombre: f.nombre, valor: f.valor, destacar: f.nombre === 'China',
            color: f.nombre === 'China' ? '--p-paises-china' : undefined,
            tip: [['Variación', conSigno(f.valor)], ['Antes', dec1(f.p0)], ['Últimos 12 meses', dec1(f.p1)],
                ['Exportaciones de China a ese país (variación)', f.china == null ? '–' : conSigno(f.china)]]
        }));
        const total = Math.round((e.total_p1 - e.total_p0) * 10) / 10;
        filas.push({ nombre: 'Total', valor: total, total: true,
            tip: [['Variación', conSigno(total)], ['Antes', dec1(e.total_p0)], ['Últimos 12 meses', dec1(e.total_p1)],
                ['Exportaciones de China a ese país (variación)', '–']] });
        Graficos.cascada(lienzo('cn-g11'), { filas, formatoValor: conSigno, titulo: alt('cn-g11') });
    }

    // Índices base 100 de las importaciones desde China, como G3 pero en euros y por Estado miembro
    function g9(d) {
        const ix = d.indices_ue;
        const series = ix.series.map(s => ({ nombre: s.nombre, color: color(s.nombre), valores: s.valores,
            destacar: s.nombre === 'España' || s.nombre === 'UE-27' }));
        Graficos.indices(lienzo('cn-g9'), { x: ix.x, etiquetas: ix.x.map(mesCorto), series, hitos: hitos(ix.x), titulo: alt('cn-g9') });
    }

    async function iniciar() {
        if (!document.querySelector('[data-grafico^="cn-"]')) return;
        let d;
        try {
            const r = await fetch(new URL('data/articulos/china-desvio.json', RAIZ));
            if (!r.ok) throw new Error(String(r.status));
            d = await r.json();
        } catch (e) {
            document.querySelectorAll('.art-fig .graficos-lienzo').forEach(el => {
                el.innerHTML = '<p class="c-nota">No se han podido cargar los datos del gráfico.</p>';
            });
            return;
        }
        const f = fuentes(d.meta);
        document.querySelectorAll('[data-fuente]').forEach(el => { el.textContent = f[el.dataset.fuente] || ''; });
        const pasos = {
            'cn-g1': () => ramas('cn-g1', d.panorama.geo, true), 'cn-g2': () => ramas('cn-g2', d.panorama.cuci, false),
            'cn-g3': () => g3(d), 'cn-g4': () => g4(d), 'cn-g5': () => g5(d), 'cn-g6': () => g6(d),
            'cn-g7': () => g7(d), 'cn-g8': () => g8(d), 'cn-g9': () => g9(d), 'cn-g10': () => g10(d), 'cn-g11': () => g11(d)
        };
        // un gráfico que falla no debe dejar en blanco los demás
        Object.entries(pasos).forEach(([id, pintar]) => {
            if (!lienzo(id)) return;
            try { pintar(); } catch (e) { console.error(id, e); }
        });
        document.documentElement.dataset.graficosListos = '1';
        new MutationObserver(() => Graficos.redibujarTodo())
            .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
