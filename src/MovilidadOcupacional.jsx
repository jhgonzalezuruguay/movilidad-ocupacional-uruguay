import React, { useState, useMemo } from 'react';

// 10 Categorías ocupacionales (ISCO-88 / ELPS Uruguay) - Sección 2.9 y Cuadro 1
const CATEGORIAS = [
  { id: 0, code: '1.L,o,d', short: '1.L,o,d', name: 'Legisladores, oficiales, directivos y gerentes' },
  { id: 1, code: '2.Prof', short: '2.Prof', name: 'Profesionales, científicos e intelectuales' },
  { id: 2, code: '3.Tec', short: '3.Tec', name: 'Técnicos y profesionales de nivel medio' },
  { id: 3, code: '4.Ofi', short: '4.Ofi', name: 'Empleados de oficina' },
  { id: 4, code: '5.Ser,ve', short: '5.Ser,ve', name: 'Trabajadores de servicios y vendedores' },
  { id: 5, code: '6a.Rp', short: '6a.Rp', name: 'Productores / patrones rurales' },
  { id: 6, code: '6b.Rt', short: '6b.Rt', name: 'Trabajadores rurales' },
  { id: 7, code: '7.OyM', short: '7.OyM', name: 'Oficiales, operarios y mecánicos' },
  { id: 8, code: '8.Op.pl', short: '8.Op.pl', name: 'Operadores de planta y maquinaria' },
  { id: 9, code: '9.TnoC', short: '9.TnoC', name: 'Trabajadores no calificados' },
];

// Cuadro 1: Matriz observada de movilidad ocupacional (N = 8.862)
const OBSERVED_MATRIX = [
  [54, 119, 73, 103, 90, 1, 12, 61, 22, 62],
  [30, 190, 89, 65, 42, 3, 11, 17, 3, 17],
  [11, 68, 59, 81, 61, 2, 4, 40, 16, 50],
  [39, 157, 96, 164, 154, 2, 16, 89, 58, 137],
  [32, 76, 65, 102, 212, 4, 17, 135, 55, 195],
  [10, 32, 23, 21, 50, 28, 32, 42, 26, 86],
  [17, 35, 20, 38, 60, 13, 58, 54, 30, 118],
  [42, 169, 137, 227, 450, 3, 35, 490, 159, 493],
  [25, 92, 81, 134, 249, 2, 23, 156, 121, 243],
  [36, 59, 55, 106, 280, 8, 84, 257, 107, 485],
];

// Cuadro 26 y Sintaxis Anexo (p. 86): Niveles k (1 a 10) del modelo topológico
const TOPO_LEVELS = [
  [4, 3, 3, 3, 6, 5, 7, 7, 10, 10],
  [4, 2, 4, 3, 7, 4, 5, 9, 9, 9],
  [6, 8, 3, 3, 7, 4, 9, 10, 10, 10],
  [8, 8, 8, 3, 7, 6, 10, 10, 5, 7],
  [5, 10, 6, 5, 5, 3, 10, 5, 5, 5],
  [5, 5, 5, 7, 5, 1, 4, 8, 3, 3],
  [6, 9, 9, 7, 9, 2, 4, 7, 7, 5],
  [10, 10, 7, 5, 5, 10, 10, 3, 8, 8],
  [10, 10, 7, 5, 5, 7, 10, 6, 3, 5],
  [6, 9, 10, 7, 5, 4, 3, 8, 8, 3],
];

// Cuadro 29: Parámetros estimados \mu^h_k (Nivel 1 = 0.00 como base)
const MU_PARAMS = {
  1: 0.0,
  2: -2.2,
  3: -3.2,
  4: -2.6,
  5: -3.8,
  6: -3.9,
  7: -4.1,
  8: -3.5,
  9: -4.7,
  10: -4.3,
};

// Ajuste Proporcional Iterativo (IPF) para frecuencias esperadas F_ij del modelo topológico
function fitTopologicalExpected(obsMatrix, levelsMatrix, muMap, maxIter = 200, tol = 1e-6) {
  const n = obsMatrix.length;
  const rowTotals = obsMatrix.map((row) => row.reduce((a, b) => a + b, 0));
  const colTotals = Array.from({ length: n }, (_, j) =>
    obsMatrix.reduce((sum, row) => sum + row[j], 0)
  );

  let est = levelsMatrix.map((row) => row.map((lvl) => Math.exp(muMap[lvl])));

  for (let iter = 0; iter < maxIter; iter++) {
    let maxDiff = 0;

    for (let i = 0; i < n; i++) {
      const rSum = est[i].reduce((a, b) => a + b, 0);
      const factor = rSum > 0 ? rowTotals[i] / rSum : 0;
      for (let j = 0; j < n; j++) {
        est[i][j] *= factor;
      }
    }

    for (let j = 0; j < n; j++) {
      const cSum = est.reduce((sum, row) => sum + row[j], 0);
      const factor = cSum > 0 ? colTotals[j] / cSum : 0;
      for (let i = 0; i < n; i++) {
        const nextVal = est[i][j] * factor;
        maxDiff = Math.max(maxDiff, Math.abs(nextVal - est[i][j]));
        est[i][j] = nextVal;
      }
    }

    if (maxDiff < tol) break;
  }

  return { expected: est, rowTotals, colTotals };
}

// Diagrama de flujo Origen -> Destino entre categorías ocupacionales (Gráfico 4)
function MobilityFlowDiagram({ matrix, highlightOrigin, onSelectOrigin }) {
  const [hoveredLink, setHoveredLink] = useState(null);

  const n = CATEGORIAS.length;
  const totalCases = useMemo(
    () => matrix.reduce((acc, row) => acc + row.reduce((a, b) => a + b, 0), 0),
    [matrix]
  );

  const width = 920;
  const height = 520;
  const topY = 48;
  const bottomY = 485;
  const usableH = bottomY - topY;
  const gap = 8;
  const barWidth = 22;
  const leftX = 155;
  const rightX = width - 155 - barWidth;
  const availableSpan = usableH - gap * (n - 1);

  const rowSums = matrix.map((r) => r.reduce((a, b) => a + b, 0));
  const colSums = Array.from({ length: n }, (_, j) =>
    matrix.reduce((s, r) => s + r[j], 0)
  );

  const leftNodes = [];
  let curY = topY;
  for (let i = 0; i < n; i++) {
    const h = Math.max((rowSums[i] / totalCases) * availableSpan, 4);
    leftNodes.push({ i, y: curY, h, sum: rowSums[i] });
    curY += h + gap;
  }

  const rightNodes = [];
  curY = topY;
  for (let j = 0; j < n; j++) {
    const h = Math.max((colSums[j] / totalCases) * availableSpan, 4);
    rightNodes.push({ j, y: curY, h, sum: colSums[j] });
    curY += h + gap;
  }

  const leftCursor = leftNodes.map((nd) => nd.y);
  const rightCursor = rightNodes.map((nd) => nd.y);

  const links = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const val = matrix[i][j];
      if (val <= 0) continue;

      const lh = (val / rowSums[i]) * leftNodes[i].h;
      const rh = (val / colSums[j]) * rightNodes[j].h;

      const y1Top = leftCursor[i];
      const y1Bot = y1Top + lh;
      leftCursor[i] = y1Bot;

      const y2Top = rightCursor[j];
      const y2Bot = y2Top + rh;
      rightCursor[j] = y2Bot;

      const x1 = leftX + barWidth;
      const x2 = rightX;
      const cx = (x1 + x2) / 2;

      const path = [
        `M ${x1} ${y1Top}`,
        `C ${cx} ${y1Top}, ${cx} ${y2Top}, ${x2} ${y2Top}`,
        `L ${x2} ${y2Bot}`,
        `C ${cx} ${y2Bot}, ${cx} ${y1Bot}, ${x1} ${y1Bot}`,
        'Z',
      ].join(' ');

      links.push({
        key: `${i}-${j}`,
        i,
        j,
        val,
        shareOfOrigin: (val / rowSums[i]) * 100,
        shareOfTotal: (val / totalCases) * 100,
        path,
        isDiag: i === j,
      });
    }
  }

  const activeOrigin = hoveredLink ? hoveredLink.i : highlightOrigin;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 px-3.5 py-2.5 rounded-lg border border-slate-200">
        <div>
          {hoveredLink ? (
            <span>
              Flujo <strong>{CATEGORIAS[hoveredLink.i].code}</strong> →{' '}
              <strong>{CATEGORIAS[hoveredLink.j].code}</strong>:{' '}
              <strong>{hoveredLink.val.toFixed(1)}</strong> casos (
              <strong>{hoveredLink.shareOfOrigin.toFixed(1)}%</strong> de salida del origen ·{' '}
              <strong>{hoveredLink.shareOfTotal.toFixed(2)}%</strong> del total)
            </span>
          ) : (
            <span>
              Pasá el cursor sobre una banda para inspeccionar el flujo o hacé clic en un origen
              para aislar su trayectoria ocupacional.
            </span>
          )}
        </div>
        {highlightOrigin !== null && (
          <button
            onClick={() => onSelectOrigin(null)}
            className="text-indigo-700 font-semibold hover:underline"
          >
            Mostrar todos los orígenes
          </button>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[680px] select-none"
          role="img"
          aria-label="Diagrama de flujo de movilidad ocupacional entre categorías de origen y destino"
        >
          <text
            x={leftX + barWidth / 2}
            y={24}
            textAnchor="middle"
            className="fill-slate-800 text-xs font-bold uppercase"
          >
            Origen (Padre)
          </text>
          <text
            x={rightX + barWidth / 2}
            y={24}
            textAnchor="middle"
            className="fill-slate-800 text-xs font-bold uppercase"
          >
            Destino (Encuestado)
          </text>

          {links.map((lk) => {
            const isHighlighted =
              (hoveredLink && hoveredLink.key === lk.key) ||
              (activeOrigin !== null && lk.i === activeOrigin);
            const dimmed = activeOrigin !== null && lk.i !== activeOrigin;

            const fill = lk.isDiag
              ? isHighlighted
                ? '#d97706'
                : '#f59e0b'
              : isHighlighted
              ? '#4f46e5'
              : '#64748b';

            return (
              <path
                key={lk.key}
                d={lk.path}
                fill={fill}
                fillOpacity={dimmed ? 0.08 : isHighlighted ? 0.72 : 0.25}
                stroke={isHighlighted ? '#1e1b4b' : 'none'}
                strokeWidth={isHighlighted ? 0.8 : 0}
                className="transition-opacity duration-150 cursor-pointer"
                onMouseEnter={() => setHoveredLink(lk)}
                onMouseLeave={() => setHoveredLink(null)}
                onClick={() =>
                  onSelectOrigin(highlightOrigin === lk.i ? null : lk.i)
                }
              />
            );
          })}

          {leftNodes.map((nd) => {
            const cat = CATEGORIAS[nd.i];
            const selected = activeOrigin === nd.i;
            return (
              <g
                key={`L-${nd.i}`}
                onClick={() => onSelectOrigin(highlightOrigin === nd.i ? null : nd.i)}
                className="cursor-pointer"
              >
                <rect
                  x={leftX}
                  y={nd.y}
                  width={barWidth}
                  height={nd.h}
                  rx={3}
                  fill={selected ? '#4338ca' : '#1e293b'}
                />
                <text
                  x={leftX - 8}
                  y={nd.y + nd.h / 2 + 4}
                  textAnchor="end"
                  className={`text-[11px] ${
                    selected ? 'fill-indigo-700 font-bold' : 'fill-slate-700 font-medium'
                  }`}
                >
                  {cat.short} ({((nd.sum / totalCases) * 100).toFixed(1)}%)
                </text>
              </g>
            );
          })}

          {rightNodes.map((nd) => {
            const cat = CATEGORIAS[nd.j];
            return (
              <g key={`R-${nd.j}`}>
                <rect
                  x={rightX}
                  y={nd.y}
                  width={barWidth}
                  height={nd.h}
                  rx={3}
                  fill="#0f766e"
                />
                <text
                  x={rightX + barWidth + 8}
                  y={nd.y + nd.h / 2 + 4}
                  textAnchor="start"
                  className="fill-slate-700 text-[11px] font-medium"
                >
                  {cat.short} ({((nd.sum / totalCases) * 100).toFixed(1)}%)
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default function MovilidadOcupacional() {
  const [selectedOrigin, setSelectedOrigin] = useState(7); // 7.OyM por defecto
  const [probMode, setProbMode] = useState('outflow'); // 'outflow' P(D|O) | 'inflow' P(O|D)
  const [selectedDestForInflow, setSelectedDestForInflow] = useState(1); // 2.Prof

  const [orOriginA, setOrOriginA] = useState(1); // 2.Prof
  const [orOriginB, setOrOriginB] = useState(9); // 9.TnoC
  const [orDest1, setOrDest1] = useState(1); // 2.Prof
  const [orDest2, setOrDest2] = useState(9); // 9.TnoC

  const [flowSource, setFlowSource] = useState('observed'); // 'observed' | 'topological'
  const [flowOriginFilter, setFlowOriginFilter] = useState(null);

  const { expected, rowTotals, colTotals } = useMemo(
    () => fitTopologicalExpected(OBSERVED_MATRIX, TOPO_LEVELS, MU_PARAMS),
    []
  );

  // Probabilidades condicionadas entre categorías ocupacionales (Observadas vs. Modelo Topológico)
  const transitionData = useMemo(() => {
    if (probMode === 'outflow') {
      const i = selectedOrigin;
      const obsTotal = rowTotals[i];
      const expTotal = expected[i].reduce((a, b) => a + b, 0);

      return CATEGORIAS.map((cat, j) => {
        const obsCount = OBSERVED_MATRIX[i][j];
        const expCount = expected[i][j];
        const level = TOPO_LEVELS[i][j];
        const mu = MU_PARAMS[level];
        return {
          cat,
          obsCount,
          expCount,
          obsProb: (obsCount / obsTotal) * 100,
          topoProb: (expCount / expTotal) * 100,
          level,
          mu,
          isSameCategory: i === j,
        };
      });
    } else {
      const j = selectedDestForInflow;
      const obsTotal = colTotals[j];
      const expTotal = expected.reduce((sum, row) => sum + row[j], 0);

      return CATEGORIAS.map((cat, i) => {
        const obsCount = OBSERVED_MATRIX[i][j];
        const expCount = expected[i][j];
        const level = TOPO_LEVELS[i][j];
        const mu = MU_PARAMS[level];
        return {
          cat,
          obsCount,
          expCount,
          obsProb: (obsCount / obsTotal) * 100,
          topoProb: (expCount / expTotal) * 100,
          level,
          mu,
          isSameCategory: i === j,
        };
      });
    }
  }, [probMode, selectedOrigin, selectedDestForInflow, expected, rowTotals, colTotals]);

  // Resumen de permanencia en misma categoría (diagonal) vs. cambio hacia otra categoría ocupacional
  const sameVsOtherSummary = useMemo(() => {
    const i = selectedOrigin;
    const obsRowTotal = rowTotals[i];
    const expRowTotal = expected[i].reduce((a, b) => a + b, 0);

    const obsSame = (OBSERVED_MATRIX[i][i] / obsRowTotal) * 100;
    const obsOther = 100 - obsSame;

    const topoSame = (expected[i][i] / expRowTotal) * 100;
    const topoOther = 100 - topoSame;

    return { obsSame, obsOther, topoSame, topoOther };
  }, [selectedOrigin, rowTotals, expected]);

  // Cálculo de Log-Odds Ratio y Odds Ratio según Ecuación 10: \mu^h_{ij} + \mu^h_{lm} - \mu^h_{im} - \mu^h_{lj}
  const oddsRatioResult = useMemo(() => {
    const mu_ij = MU_PARAMS[TOPO_LEVELS[orOriginA][orDest1]];
    const mu_lm = MU_PARAMS[TOPO_LEVELS[orOriginB][orDest2]];
    const mu_im = MU_PARAMS[TOPO_LEVELS[orOriginA][orDest2]];
    const mu_lj = MU_PARAMS[TOPO_LEVELS[orOriginB][orDest1]];

    const logOR = mu_ij + mu_lm - mu_im - mu_lj;
    const orValue = Math.exp(logOR);

    const f_ij = expected[orOriginA][orDest1];
    const f_im = expected[orOriginA][orDest2];
    const f_lj = expected[orOriginB][orDest1];
    const f_lm = expected[orOriginB][orDest2];

    const pDest1GivenA = (f_ij / (f_ij + f_im)) * 100;
    const pDest1GivenB = (f_lj / (f_lj + f_lm)) * 100;

    return {
      mu_ij,
      mu_lm,
      mu_im,
      mu_lj,
      lvl_ij: TOPO_LEVELS[orOriginA][orDest1],
      lvl_lm: TOPO_LEVELS[orOriginB][orDest2],
      lvl_im: TOPO_LEVELS[orOriginA][orDest2],
      lvl_lj: TOPO_LEVELS[orOriginB][orDest1],
      logOR,
      orValue,
      pDest1GivenA,
      pDest1GivenB,
    };
  }, [orOriginA, orOriginB, orDest1, orDest2, expected]);

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-8 bg-slate-50 text-slate-900 font-sans">
      {/* Encabezado e Indicadores Globales (Cuadros 6 y 34) */}
      <header className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              ELPS Uruguay (BPS) · N = 8.862 · Modelo Topológico (10 Niveles)
            </span>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              Simulador de Movilidad Ocupacional
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Tesis de Maestría de José González Gómez (FCS - UdelaR). Ajuste del modelo
              topológico: G² = 40,80 (72 gl, p = 0,9989), Pseudo-R² = 97,6%, BIC = -613,65.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center shrink-0">
            <div className="bg-slate-100 rounded-lg p-3">
              <div className="text-xs text-slate-500">Movilidad Total</div>
              <div className="text-lg font-bold text-slate-800">79,0%</div>
              <div className="text-[11px] text-slate-500">Inmovilidad: 21,0%</div>
            </div>
            <div className="bg-indigo-50 rounded-lg p-3">
              <div className="text-xs text-indigo-600">Circulatoria</div>
              <div className="text-lg font-bold text-indigo-900">55,0%</div>
              <div className="text-[11px] text-indigo-600">69,6% del total móvil</div>
            </div>
            <div className="bg-emerald-50 rounded-lg p-3">
              <div className="text-xs text-emerald-700">Estructural</div>
              <div className="text-lg font-bold text-emerald-900">24,0%</div>
              <div className="text-[11px] text-emerald-700">30,4% del total móvil</div>
            </div>
          </div>
        </div>
      </header>

      {/* Sección 1: Probabilidades Condicionales entre Categorías Ocupacionales */}
      <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              1. Probabilidades entre Categorías Ocupacionales (Observadas vs. Modelo Topológico)
            </h2>
            <p className="text-sm text-slate-500">
              {probMode === 'outflow'
                ? 'Probabilidad de pasar a cada categoría ocupacional de destino dado el origen P(Destino | Origen).'
                : 'Probabilidad de provenir de cada categoría ocupacional de origen dado el destino P(Origen | Destino).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                onClick={() => setProbMode('outflow')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                  probMode === 'outflow'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Salida: Desde Origen (Outflow)
              </button>
              <button
                onClick={() => setProbMode('inflow')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                  probMode === 'inflow'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Entrada: Hacia Destino (Inflow)
              </button>
            </div>

            {probMode === 'outflow' ? (
              <select
                value={selectedOrigin}
                onChange={(e) => setSelectedOrigin(Number(e.target.value))}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {CATEGORIAS.map((c) => (
                  <option key={c.id} value={c.id}>
                    Origen: {c.code} — {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={selectedDestForInflow}
                onChange={(e) => setSelectedDestForInflow(Number(e.target.value))}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {CATEGORIAS.map((c) => (
                  <option key={c.id} value={c.id}>
                    Destino: {c.code} — {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {probMode === 'outflow' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs">
            <div>
              <span className="text-slate-500">Permanencia en misma categoría (i = j): </span>
              <strong className="text-amber-800">
                Topológico {sameVsOtherSummary.topoSame.toFixed(1)}%
              </strong>{' '}
              <span className="text-slate-500">
                (Observado {sameVsOtherSummary.obsSame.toFixed(1)}%)
              </span>
            </div>
            <div>
              <span className="text-slate-500">Cambio hacia otra categoría (i ≠ j): </span>
              <strong className="text-indigo-800">
                Topológico {sameVsOtherSummary.topoOther.toFixed(1)}%
              </strong>{' '}
              <span className="text-slate-500">
                (Observado {sameVsOtherSummary.obsOther.toFixed(1)}%)
              </span>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {transitionData.map((item) => (
            <div
              key={item.cat.id}
              className={`p-3 rounded-lg border ${
                item.isSameCategory
                  ? 'bg-amber-50/70 border-amber-200'
                  : 'bg-slate-50/60 border-slate-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-800">{item.cat.code}</span>
                  <span className="text-slate-600">{item.cat.name}</span>
                  {item.isSameCategory && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                      Misma categoría (diagonal)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <span className="text-slate-500">
                    Nivel K={item.level} (μʰ = {item.mu.toFixed(1)})
                  </span>
                  <span className="font-semibold text-indigo-700">
                    Topológico: {item.topoProb.toFixed(1)}%
                  </span>
                  <span className="text-slate-600">
                    Observado: {item.obsProb.toFixed(1)}% ({item.obsCount} casos)
                  </span>
                </div>
              </div>

              <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-2.5 rounded-full transition-all duration-300 ${
                    item.isSameCategory ? 'bg-amber-500' : 'bg-indigo-600'
                  }`}
                  style={{ width: `${Math.min(item.topoProb * 2.2, 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Sección 2: Diagrama de Flujo Origen -> Destino (Estilo Gráfico 4) */}
      <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              2. Flujo Ocupacional Origen → Destino (Visualización de Marginales y Lazos)
            </h2>
            <p className="text-sm text-slate-500">
              Representación inspirada en el Gráfico 4 de la tesis: conecta los márgenes de origen
              (izquierda) y destino (derecha) entre las 10 categorías ocupacionales.
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1 shrink-0">
            <button
              onClick={() => setFlowSource('observed')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                flowSource === 'observed'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Observado (Cuadro 1)
            </button>
            <button
              onClick={() => setFlowSource('topological')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                flowSource === 'topological'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Esperado Topológico
            </button>
          </div>
        </div>

        <MobilityFlowDiagram
          matrix={flowSource === 'topological' ? expected : OBSERVED_MATRIX}
          highlightOrigin={flowOriginFilter}
          onSelectOrigin={setFlowOriginFilter}
        />
      </section>

      {/* Sección 3: Calculadora de Log-Odds y Odds Ratios (Subtabla 2x2) */}
      <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-800">
            3. Calculadora de Ventajas Relativas: Log-Odds y Odds Ratios (Modelo Topológico)
          </h2>
          <p className="text-sm text-slate-500">
            Compara las chances relativas entre dos orígenes (i vs. l) y dos destinos ocupacionales
            (j vs. m) a partir de los parámetros μʰ de la matriz topológica (Ecuación 10).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Origen A (i)
                </label>
                <select
                  value={orOriginA}
                  onChange={(e) => setOrOriginA(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Origen B de comparación (l)
                </label>
                <select
                  value={orOriginB}
                  onChange={(e) => setOrOriginB(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Destino j
                </label>
                <select
                  value={orDest1}
                  onChange={(e) => setOrDest1(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Destino m
                </label>
                <select
                  value={orDest2}
                  onChange={(e) => setOrDest2(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2">
              <div className="text-xs font-semibold text-slate-600 mb-2">
                Subtabla 2×2 de parámetros μʰ y niveles K:
              </div>
              <table className="w-full text-xs border-collapse bg-white rounded overflow-hidden border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="p-2 border border-slate-200 text-left">Origen \ Destino</th>
                    <th className="p-2 border border-slate-200">{CATEGORIAS[orDest1].code}</th>
                    <th className="p-2 border border-slate-200">{CATEGORIAS[orDest2].code}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-2 border border-slate-200 font-semibold">
                      {CATEGORIAS[orOriginA].code}
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      μʰ = {oddsRatioResult.mu_ij.toFixed(1)} (K={oddsRatioResult.lvl_ij})
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      μʰ = {oddsRatioResult.mu_im.toFixed(1)} (K={oddsRatioResult.lvl_im})
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border border-slate-200 font-semibold">
                      {CATEGORIAS[orOriginB].code}
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      μʰ = {oddsRatioResult.mu_lj.toFixed(1)} (K={oddsRatioResult.lvl_lj})
                    </td>
                    <td className="p-2 border border-slate-200 text-center">
                      μʰ = {oddsRatioResult.mu_lm.toFixed(1)} (K={oddsRatioResult.lvl_lm})
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col justify-between bg-indigo-950 text-white rounded-lg p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-indigo-900/70 rounded-lg p-3.5">
                <div className="text-xs text-indigo-300">Log-Odds Ratio (log θ)</div>
                <div className="text-2xl font-bold mt-1">{oddsRatioResult.logOR.toFixed(2)}</div>
                <div className="text-[11px] text-indigo-300 mt-1">
                  {Math.abs(oddsRatioResult.logOR) < 1e-9
                    ? 'Independencia local (log θ = 0)'
                    : oddsRatioResult.logOR > 0
                    ? 'Asociación positiva a favor de A→j'
                    : 'Asociación inversa (favorece B→j)'}
                </div>
              </div>

              <div className="bg-indigo-900/70 rounded-lg p-3.5">
                <div className="text-xs text-indigo-300">Odds Ratio (exp(log θ))</div>
                <div className="text-2xl font-bold mt-1">
                  {oddsRatioResult.orValue >= 100
                    ? oddsRatioResult.orValue.toFixed(1)
                    : oddsRatioResult.orValue.toFixed(2)}
                  x
                </div>
                <div className="text-[11px] text-indigo-300 mt-1">Razón de chances relativas</div>
              </div>
            </div>

            <div className="text-sm text-indigo-100 leading-relaxed bg-indigo-900/40 p-3.5 rounded-lg">
              Para alguien de origen <strong>{CATEGORIAS[orOriginA].code}</strong> frente a alguien
              de origen <strong>{CATEGORIAS[orOriginB].code}</strong>, la chance relativa de
              ubicarse en <strong>{CATEGORIAS[orDest1].code}</strong> en lugar de{' '}
              <strong>{CATEGORIAS[orDest2].code}</strong> es{' '}
              <strong className="text-amber-300">
                {oddsRatioResult.orValue.toFixed(2)} veces
              </strong>
              . En probabilidad condicional restringida a esos dos destinos, representa un{' '}
              <strong>{oddsRatioResult.pDest1GivenA.toFixed(1)}%</strong> para{' '}
              {CATEGORIAS[orOriginA].code} frente a un{' '}
              <strong>{oddsRatioResult.pDest1GivenB.toFixed(1)}%</strong> para{' '}
              {CATEGORIAS[orOriginB].code}.
            </div>
          </div>
        </div>
      </section>

      {/* Sección 4: Mapa completo de la Matriz Topológica 10x10 */}
      <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            4. Matriz Topológica 10×10: Niveles (K) y Parámetros de Interacción (μʰ)
          </h2>
          <p className="text-sm text-slate-500">
            Hacé clic en cualquier fila para cargar ese origen en el simulador de probabilidades.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="p-2 border border-slate-200 text-left">Origen \ Destino</th>
                {CATEGORIAS.map((c) => (
                  <th key={c.id} className="p-2 border border-slate-200 text-center">
                    {c.code}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CATEGORIAS.map((orig, i) => (
                <tr
                  key={orig.id}
                  onClick={() => {
                    setSelectedOrigin(i);
                    setProbMode('outflow');
                  }}
                  className={`cursor-pointer transition ${
                    selectedOrigin === i && probMode === 'outflow'
                      ? 'bg-indigo-50'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="p-2 border border-slate-200 font-semibold whitespace-nowrap">
                    {orig.code}
                  </td>
                  {CATEGORIAS.map((dest, j) => {
                    const lvl = TOPO_LEVELS[i][j];
                    const mu = MU_PARAMS[lvl];
                    const isDiag = i === j;
                    return (
                      <td
                        key={dest.id}
                        className={`p-2 border border-slate-200 text-center ${
                          isDiag
                            ? 'bg-amber-100/80 font-bold text-amber-950'
                            : lvl <= 3
                            ? 'bg-sky-50 text-sky-900'
                            : 'text-slate-700'
                        }`}
                        title={`Origen: ${orig.name} → Destino: ${dest.name} | Observados: ${OBSERVED_MATRIX[i][j]}`}
                      >
                        <div>K={lvl}</div>
                        <div className="text-[10px] text-slate-500">{mu.toFixed(1)}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
