// src/diagnosticoLogic.js

// 1. Validar que el payload tenga la forma mínima correcta
export function validatePayload(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Cuerpo de la petición inválido" }
  }

  if (!body.formVersion) {
    return { ok: false, error: "Falta formVersion" }
  }

  if (!body.rawAnswers || typeof body.rawAnswers !== "object") {
    return { ok: false, error: "Faltan rawAnswers" }
  }

  // Podrías agregar validaciones más estrictas (p1..p12 obligatorias, etc.)
  return { ok: true }
}

// 2. Mapear patrón (Eje 1)
function mapPatron(raw) {
  const p1 = raw.p1_patron_general
  const p2 = raw.p2_patron_secado

  // Default
  let tipo = "incierto"

  // Reglas base
  if (p1 === "liso") tipo = "liso"
  if (p1 === "ondulado") tipo = "ondulado"
  if (p1 === "rizado") tipo = "rizado"
  if (p1 === "muy_rizado_afro") tipo = "afro_muy_rizado"

  // Afinar con P2
  if (p2 === "totalmente_lacio") tipo = "liso"
  if (p2 === "onda_suave" && tipo === "incierto") tipo = "ondulado"
  if (p2 === "ondas_definidas" && tipo === "incierto") tipo = "ondulado"
  if (p2 === "rulos_marcados" && tipo === "incierto") tipo = "rizado"
  if (p2 === "rizo_muy_apretado") tipo = "afro_muy_rizado"

  return {
    tipo, // "liso" | "ondulado" | "rizado" | "afro_muy_rizado" | "incierto"
  }
}

// 3. Grosor y densidad (directo)
function mapGrosor(raw) {
  // "fino" | "medio" | "grueso" o "desconocido"
  const valid = ["fino", "medio", "grueso"]
  return valid.includes(raw.p3_grosor) ? raw.p3_grosor : "desconocido"
}

function mapDensidad(raw) {
  // p4: "baja" | "media" | "alta"
  const valid = ["baja", "media", "alta"]
  return valid.includes(raw.p4_densidad) ? raw.p4_densidad : "desconocida"
}

// 4. Porosidad (Eje 2) con sistema de puntaje
function mapPorosidad(raw) {
  let scoreBaja = 0
  let scoreAlta = 0

  // P5: mojado rapidez
  if (raw.p5_mojado_rapidez === "tarda_bastante") scoreBaja++
  if (raw.p5_mojado_rapidez === "instantaneo") scoreAlta++

  // P6: secado rapidez
  if (raw.p6_secado_rapidez === "muy_lento") scoreBaja++
  if (raw.p6_secado_rapidez === "muy_rapido") scoreAlta++

  // P7: reacción productos
  if (raw.p7_reaccion_productos === "repelen") scoreBaja++
  if (raw.p7_reaccion_productos === "absorbe_pero_sigue_seco") scoreAlta++

  let porosidad
  if (scoreBaja > scoreAlta) porosidad = "baja"
  else if (scoreAlta > scoreBaja) porosidad = "alta"
  else porosidad = "media"

  return porosidad
}

// 5. Cuero cabelludo (Eje 3)
function mapCueroCabelludo(raw) {
  let tipo = "normal"
  if (raw.p8_cuero_cabelludo === "seco") tipo = "seco"
  if (raw.p8_cuero_cabelludo === "graso") tipo = "graso"

  let caspa = "ninguna"
  if (raw.p9_caspa === "caspa_blanca") caspa = "seca"
  if (raw.p9_caspa === "dermatitis_seborreica") caspa = "seborreica"

  const sensible = raw.p10_sensibilidad === "si"

  return {
    tipo,
    caspa,     // "ninguna" | "seca" | "seborreica"
    sensible,  // true/false
  }
}

// 6. Estado estructural / daño (Eje 4)
function mapEstadoCabello(raw) {
  let danioQuimico = "ninguno"
  if (raw.p11_color_deco === "coloracion") danioQuimico = "coloracion"
  if (raw.p11_color_deco === "decoloracion") danioQuimico = "decoloracion"

  let danioTermico = "bajo"
  if (raw.p12_calor === "uno_dos_veces_semana") danioTermico = "medio"
  if (raw.p12_calor === "tres_o_mas_veces_semana") danioTermico = "alto"

  const sintomas = Array.isArray(raw.p13_estado) ? raw.p13_estado : []

  return {
    danioQuimico,
    danioTermico,
    sintomas,
  }
}

// 7. Prioridades de tratamiento (en base al perfil)
function calcularPrioridades({ porosidad, cueroCabelludo, estadoCabello }) {
  const prioridades = []

  // Daño / porosidad
  if (porosidad === "alta") {
    prioridades.push("reparar_danio_y_sellado_cuticula")
  }

  // Cuero cabelludo
  if (cueroCabelludo.tipo === "graso") {
    prioridades.push("equilibrar_grasa_cuero_cabelludo")
  }
  if (cueroCabelludo.tipo === "seco" || cueroCabelludo.sensible) {
    prioridades.push("hidratar_y_calmar_cuero_cabelludo")
  }
  if (cueroCabelludo.caspa !== "ninguna") {
    prioridades.unshift("tratar_caspa") // la caspa va al principio
  }

  // Síntomas en largos
  if (estadoCabello.sintomas.includes("frizz")) {
    prioridades.push("controlar_frizz")
  }
  if (estadoCabello.sintomas.includes("seco")) {
    prioridades.push("hidratar_largos_y_puntas")
  }
  if (estadoCabello.sintomas.includes("puntas_abiertas")) {
    prioridades.push("prevenir_quiebre_y_puntas_abiertas")
  }
  if (estadoCabello.danioQuimico === "decoloracion") {
    prioridades.unshift("reparar_decoloracion")
  } else if (estadoCabello.danioQuimico === "coloracion") {
    prioridades.push("proteger_y_mantener_color")
  }

  // Eliminar duplicados manteniendo orden
  const sinDuplicados = [...new Set(prioridades)]

  return sinDuplicados
}

// 8. Función principal de diagnóstico
export function buildPerfilTecnico(body) {
  const { rawAnswers, formVersion } = body

  const patron = mapPatron(rawAnswers)
  const grosor = mapGrosor(rawAnswers)
  const densidad = mapDensidad(rawAnswers)
  const porosidad = mapPorosidad(rawAnswers)
  const cueroCabelludo = mapCueroCabelludo(rawAnswers)
  const estadoCabello = mapEstadoCabello(rawAnswers)

  const perfilTecnico = {
    formVersion,
    patron,
    grosor,
    densidad,
    porosidad,
    cueroCabelludo,
    estadoCabello,
  }

  const prioridades = calcularPrioridades({
    porosidad,
    cueroCabelludo,
    estadoCabello,
  })

  return {
    perfilTecnico,
    prioridades,
  }
}
