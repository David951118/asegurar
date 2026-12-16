import MUNICIPIOS from "../../data/municipiosRndc.json";

/**
 * Campos de los formularios de expedición RNDC, según el diccionario de datos
 * oficial (Guía de Remesa V4, Guía de Manifiesto V7 y Guía de Cumplidos 2026).
 *
 * Cada campo: [variable, etiqueta, ayuda, { opciones | tipo, req }]
 *   tipo: fecha | hora | numero
 */

export const op = (pares) => pares.map(([value, label]) => ({ value, label }));

const OPC_MUNICIPIO = op(MUNICIPIOS);
const OPC_TIPO_ID = op([
  ["C", "Cédula"],
  ["N", "NIT (con dígito de verificación)"],
  ["E", "Cédula de extranjería"],
  ["P", "Pasaporte"],
]);
const OPC_RESPONSABLE = op([
  ["R", "Remitente"],
  ["D", "Destinatario"],
  ["E", "Empresa de transporte"],
]);

export const OPC_MOTIVO_REMESA = op([
  ["D", "Error de digitación"],
  ["S", "Cancelación del servicio"],
]);
export const OPC_MOTIVO_MANIFIESTO = op([
  ["D", "Error de digitación"],
  ["S", "Cancelación del servicio"],
  ["R", "Cambio en las remesas"],
  ["T", "Cambio de tarifa o valores"],
  ["G", "Cambio de destino por el generador"],
  ["C", "Cambio de conductor"],
  ["V", "Cambio de vehículo"],
]);
export const OPC_TIPO_MANIFIESTO = op([
  ["G", "General"],
  ["M", "Multiparada"],
  ["U", "Municipal / urbano"],
  ["W", "Viaje vacío (sin remesas)"],
]);

const req = { req: true };
const numero = { req: true, tipo: "numero" };
const fecha = { req: true, tipo: "fecha" };
const hora = { req: true, tipo: "hora" };
const lista = (opciones) => ({ req: true, opciones });

export const CAMPOS_REMESA = [
  ["CODOPERACIONTRANSPORTE", "Tipo de operación", "", lista(op([
    ["G", "General"],
    ["P", "Mercancía consolidada (paqueteo)"],
    ["C", "Contenedor cargado"],
    ["V", "Contenedor vacío"],
  ]))],
  ["CODNATURALEZACARGA", "Naturaleza de la carga", "", lista(op([
    ["1", "Carga normal"],
    ["2", "Mercancía peligrosa"],
    ["3", "Extradimensionada"],
    ["4", "Extrapesada"],
    ["5", "Residuos peligrosos"],
    ["6", "Semovientes"],
    ["7", "Refrigerada"],
  ]))],
  ["MERCANCIAREMESA", "Código del producto", "6 dígitos, ej: 000201", req],
  ["DESCRIPCIONCORTAPRODUCTO", "Descripción del producto", "Ej: CARNE REFRIGERADA", req],
  ["CANTIDADCARGADA", "Cantidad cargada", "Ej: 22000", numero],
  ["UNIDADMEDIDACAPACIDAD", "Unidad de medida", "", lista(op([["1", "Kilogramos"], ["2", "Galones"]]))],
  ["CODTIPOEMPAQUE", "Código de empaque", "Maestro Empaques del RNDC, ej: 0", req],
  ["PESOCONTENEDORVACIO", "Peso del contenedor vacío (kg)", "Solo contenedores", { tipo: "numero" }],
  ["CODIGOUN", "Código UN", "Solo mercancía peligrosa"],
  ["ESTADOMERCANCIA", "Estado de la mercancía", "Solo peligrosa: S, L o G"],
  ["CODTIPOIDPROPIETARIO", "Tipo ID del generador de la carga", "", lista(OPC_TIPO_ID)],
  ["NUMIDPROPIETARIO", "Número ID del generador", "Cliente que contrata el transporte", req],
  ["CODSEDEPROPIETARIO", "Sede del generador", "Ej: 0", req],
  ["CODTIPOIDREMITENTE", "Tipo ID del sitio de cargue", "", lista(OPC_TIPO_ID)],
  ["NUMIDREMITENTE", "Número ID del remitente", "", req],
  ["CODSEDEREMITENTE", "Sede del remitente", "Ej: 0", req],
  ["FECHACITAPACTADACARGUE", "Fecha de la cita de cargue", "", fecha],
  ["HORACITAPACTADACARGUE", "Hora de la cita de cargue", "", hora],
  ["HORASPACTOCARGA", "Horas pactadas de cargue", "Ej: 2", numero],
  ["MINUTOSPACTOCARGA", "Minutos pactados de cargue", "Ej: 0", numero],
  ["CODTIPOIDDESTINATARIO", "Tipo ID del sitio de descargue", "", lista(OPC_TIPO_ID)],
  ["NUMIDDESTINATARIO", "Número ID del destinatario", "", req],
  ["CODSEDEDESTINATARIO", "Sede del destinatario", "Ej: 1", req],
  ["FECHACITAPACTADADESCARGUE", "Fecha de la cita de descargue", "", fecha],
  ["HORACITAPACTADADESCARGUEREMESA", "Hora de la cita de descargue", "", hora],
  ["HORASPACTODESCARGUE", "Horas pactadas de descargue", "Ej: 2", numero],
  ["MINUTOSPACTODESCARGUE", "Minutos pactados de descargue", "Ej: 0", numero],
  ["DUENOPOLIZA", "Dueño de la póliza (opcional)", "E = Empresa de transporte"],
  ["NUMPOLIZATRANSPORTE", "Número de póliza (opcional)", ""],
  ["FECHAVENCIMIENTOPOLIZACARGA", "Vencimiento de la póliza (opcional)", "", { tipo: "fecha" }],
  ["COMPANIASEGURO", "NIT de la aseguradora (opcional)", ""],
  ["ORDENSERVICIOGENERADOR", "Orden de servicio (opcional)", "Máximo 20 caracteres"],
];

// Tipo, placa, conductor, aceptación electrónica y FOPAT van aparte.
export const CAMPOS_MANIFIESTO = [
  ["FECHAEXPEDICIONMANIFIESTO", "Fecha de expedición (cargue)", "", fecha],
  ["CODMUNICIPIOORIGENMANIFIESTO", "Municipio de origen", "", lista(OPC_MUNICIPIO)],
  ["CODMUNICIPIODESTINOMANIFIESTO", "Municipio de destino", "", lista(OPC_MUNICIPIO)],
  ["CODIDTITULARMANIFIESTO", "Tipo ID del titular", "", lista(OPC_TIPO_ID)],
  ["NUMIDTITULARMANIFIESTO", "Número ID del titular", "Propietario o tenedor a quien se le paga", req],
  ["NUMPLACAREMOLQUE", "Placa del remolque (opcional)", ""],
  ["VALORFLETEPACTADOVIAJE", "Valor a pagar del viaje ($)", "No inferior al SICE-TAC", numero],
  ["RETENCIONFUENTEMANIFIESTO", "Retención en la fuente ($)", "En pesos, sin centavos", numero],
  ["RETENCIONICAMANIFIESTOCARGA", "Retención ICA (por mil)", "Ej: 3", req],
  ["VALORANTICIPOMANIFIESTO", "Valor del anticipo ($)", "Puede ser 0", numero],
  ["CODMUNICIPIOPAGOSALDO", "Municipio de pago del saldo", "", lista(OPC_MUNICIPIO)],
  ["FECHAPAGOSALDOMANIFIESTO", "Fecha de pago del saldo", "", fecha],
  ["CODRESPONSABLEPAGOCARGUE", "Quién paga el cargue", "", lista(OPC_RESPONSABLE)],
  ["CODRESPONSABLEPAGODESCARGUE", "Quién paga el descargue", "", lista(OPC_RESPONSABLE)],
  ["MANNROMANIFIESTOTRANSBORDO", "Manifiesto que reemplaza (opcional)", "Solo trasbordo o reemplazo"],
  ["OBSERVACIONES", "Recomendaciones (opcional)", ""],
];

export const CAMPOS_CUMPLIR_REMESA = [
  ["CANTIDADCARGADA", "Cantidad cargada", "", numero],
  ["CANTIDADENTREGADA", "Cantidad entregada", "", numero],
  ["FECHAENTRADACARGUE", "Fecha de entrada al cargue", "", fecha],
  ["HORAENTRADACARGUEREMESA", "Hora de entrada al cargue", "", hora],
  ["FECHAENTRADADESCARGUE", "Fecha de entrada al descargue", "", fecha],
  ["HORAENTRADADESCARGUECUMPLIDO", "Hora de entrada al descargue", "", hora],
  ["OBSERVACIONES", "Observaciones (opcional)", ""],
];

export const CAMPOS_CUMPLIR_MANIFIESTO = [
  ["FECHAENTREGADOCUMENTOS", "Fecha de entrega de documentos", "", fecha],
  ["VALORADICIONALHORASCARGUE", "Adicional por demora en cargue ($, opcional)", "", { tipo: "numero" }],
  ["VALORADICIONALHORASDESCARGUE", "Adicional por demora en descargue ($, opcional)", "", { tipo: "numero" }],
  ["RETENCIONFUENTEMANIFIESTO", "Retención en la fuente final ($)", "", numero],
  ["OBSERVACIONES", "Observaciones (opcional)", ""],
];

export const CAMPOS_TERCERO = [
  ["CODTIPOIDTERCERO", "Tipo ID", "", lista(OPC_TIPO_ID)],
  ["NUMIDTERCERO", "Número ID", "NIT con dígito de verificación", req],
  ["NOMIDTERCERO", "Nombres / Razón social", "", req],
  ["PRIMERAPELLIDOIDTERCERO", "Primer apellido", "Solo personas"],
  ["SEGUNDOAPELLIDOIDTERCERO", "Segundo apellido", ""],
  ["CODSEDETERCERO", "Código de la sede", "Ej: 0 (conductor: vacío)"],
  ["NOMSEDETERCERO", "Nombre de la sede", "Ej: BODEGA PASTO"],
  ["NUMTELEFONOCONTACTO", "Teléfono", ""],
  ["NOMENCLATURADIRECCION", "Dirección", "", req],
  ["CODMUNICIPIORNDC", "Municipio", "", lista(OPC_MUNICIPIO)],
  ["LATITUD", "Latitud de la sede", "Ej: 4.726450"],
  ["LONGITUD", "Longitud de la sede", "Ej: -74.062040"],
  ["NUMLICENCIACONDUCCION", "Licencia (si es conductor)", ""],
  ["CODCATEGORIALICENCIACONDUCCION", "Categoría de la licencia", "Ej: C2"],
  ["FECHAVENCIMIENTOLICENCIA", "Vencimiento de la licencia", "", { tipo: "fecha" }],
];

export const CAMPOS_VEHICULO = [
  ["CODCONFIGURACIONUNIDADCARGA", "Configuración", "Código RNDC, ej: 55", req],
  ["PESOVEHICULOVACIO", "Peso vacío (kg)", "", numero],
  ["CODTIPOCARROCERIA", "Tipo de carrocería", "Código RNDC, ej: 0", req],
  ["CODTIPOIDTENEDOR", "Tipo ID del tenedor", "", lista(OPC_TIPO_ID)],
  ["NUMIDTENEDOR", "Número ID del tenedor", "", req],
];

/** AAAA-MM-DD (input) ↔ DD/MM/AAAA (RNDC) */
export const aRndc = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
export const aIso = (f) => (f ? f.split("/").reverse().join("-") : "");

/** Primer campo obligatorio sin llenar, o undefined */
export const campoFaltante = (campos, valores) =>
  campos.find(([k, , , o]) => o?.req && String(valores[k] ?? "").trim() === "");

/** Retención FOPAT: 0,1 % en pesos; solo vehículos de más de 10,5 toneladas */
export const calcularFopat = (valor, aplica) =>
  aplica ? String(Math.round((Number(valor) || 0) * 0.001)) : "0";

export const soloAlfanumerico = (texto) => texto.replace(/[^A-Za-z0-9]/g, "");
