import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Tag } from "primereact/tag";
import { Button } from "primereact/button";
import { Toast } from "primereact/toast";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { Password } from "primereact/password";
import { InputSwitch } from "primereact/inputswitch";
import { MultiSelect } from "primereact/multiselect";
import { Dropdown } from "primereact/dropdown";
import RndcService from "../../Services/rndcApi";
import { useAuth } from "../../Context/AuthContext";
import { RNDC_EXPEDICION_HABILITADA } from "../../config/featureFlags";
import {
  CAMPOS_REMESA,
  CAMPOS_MANIFIESTO,
  CAMPOS_CUMPLIR_REMESA,
  CAMPOS_CUMPLIR_MANIFIESTO,
  CAMPOS_TERCERO,
  CAMPOS_VEHICULO,
  OPC_MOTIVO_REMESA,
  OPC_MOTIVO_MANIFIESTO,
  OPC_TIPO_MANIFIESTO,
  aRndc,
  aIso,
  campoFaltante,
  calcularFopat,
  soloAlfanumerico,
} from "./expedicionCampos";
import "./rndc-theme.css";

/**
 * EXPEDICIÓN DE MANIFIESTOS RNDC (rol empresa de transporte)
 * Acceso exclusivo CLIENTE_ADMIN / ADMIN — el backend valida de nuevo (403).
 * Diseño: tokens del sitio (rndc-theme.css) con modo claro/oscuro.
 */

const ESTADO_SEVERITY = {
  BORRADOR: "secondary",
  RADICADA: "success",
  RADICADO: "success",
  ACEPTADO: "info",
  CUMPLIDA: "info",
  CUMPLIDO: "info",
  ANULADA: "danger",
  ANULADO: "danger",
};

// Equivalencia tipo de identificación local → código RNDC
const TIPO_ID_RNDC = { CC: "C", NIT: "N", CE: "E", PASAPORTE: "P", PEP: "C" };

const pesos = (n) => `$${Number(n || 0).toLocaleString("es-CO")}`;

/** Formulario genérico de variables del diccionario RNDC */
function FormVariables({ campos, valores, onChange }) {
  const escribir = (clave, tipo, texto) => {
    if (tipo === "fecha") return onChange(clave, aRndc(texto));
    if (tipo === "numero") return onChange(clave, texto.replace(/\D/g, ""));
    if (/^(NUMID|NUMPLACA|MANNRO)/.test(clave))
      return onChange(clave, soloAlfanumerico(texto).toUpperCase());
    return onChange(clave, texto);
  };
  const tipoInput = { fecha: "date", hora: "time" };
  return (
    <div className="rndc-grid">
      {campos.map(([clave, etiqueta, ayuda, o = {}]) => (
        <div className="rndc-field" key={clave}>
          <label htmlFor={`f-${clave}`}>
            {etiqueta}
            {o.req ? " *" : ""}
          </label>
          {o.opciones ? (
            <Dropdown
              inputId={`f-${clave}`}
              value={valores[clave] || null}
              options={o.opciones}
              onChange={(e) => onChange(clave, e.value)}
              placeholder="Seleccione"
              filter={o.opciones.length > 10}
              virtualScrollerOptions={
                o.opciones.length > 100 ? { itemSize: 43 } : undefined
              }
            />
          ) : (
            <InputText
              id={`f-${clave}`}
              type={tipoInput[o.tipo] || "text"}
              inputMode={o.tipo === "numero" ? "numeric" : undefined}
              value={o.tipo === "fecha" ? aIso(valores[clave]) : valores[clave] || ""}
              onChange={(e) => escribir(clave, o.tipo, e.target.value)}
              placeholder={ayuda}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export default function ExpedicionRndc() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const toast = useRef(null);

  const [userData, setUserData] = useState({ username: "", roles: [], persona: "" });
  useEffect(() => {
    const stored = JSON.parse(localStorage.getItem("rndc_user") || "{}");
    setUserData({
      username: stored.username || "",
      roles: stored.roles || [],
      persona: stored.persona || stored.username || "",
    });
    if (!localStorage.getItem("rndc_token")) navigate("/rndc");
  }, [navigate]);

  const roles = userData.roles || [];
  const puedeExpedir =
    roles.includes("ROLE_ADMIN") ||
    roles.includes("ROLE_SUPER_ADMIN") ||
    roles.includes("ROLE_CLIENTE_ADMIN");

  const [activeTab, setActiveTab] = useState("manifiestos");
  const [loading, setLoading] = useState(false);

  // Credencial
  const [credencial, setCredencial] = useState(null);
  const [formCred, setFormCred] = useState({
    nitEmpresaTransporte: "",
    usuarioWS: "",
    password: "",
    modoPruebas: true,
  });
  const [verificando, setVerificando] = useState(false);

  // Datos
  const [remesas, setRemesas] = useState([]);
  const [manifiestos, setManifiestos] = useState([]);
  const [consumo, setConsumo] = useState(null);
  // Flota y conductores desde la bd (Mongo), acotados a la empresa
  const [vehiculosEmpresa, setVehiculosEmpresa] = useState([]);
  const [conductores, setConductores] = useState([]);

  // Formularios
  const [showRemesa, setShowRemesa] = useState(false);
  const [consecutivoRemesa, setConsecutivoRemesa] = useState("");
  const [varsRemesa, setVarsRemesa] = useState({});

  const [showManifiesto, setShowManifiesto] = useState(false);
  const [numManifiesto, setNumManifiesto] = useState("");
  const [remesasSeleccionadas, setRemesasSeleccionadas] = useState([]);
  const [varsManifiesto, setVarsManifiesto] = useState({});
  const [placaSeleccionada, setPlacaSeleccionada] = useState(null);
  const [conductorSeleccionado, setConductorSeleccionado] = useState(null);
  const [aceptacionElectronica, setAceptacionElectronica] = useState("SI");

  const [showMaestro, setShowMaestro] = useState(null); // 'tercero' | 'vehiculo'
  const [varsMaestro, setVarsMaestro] = useState({});
  const [placaMaestro, setPlacaMaestro] = useState(null);

  const [anulando, setAnulando] = useState(null); // {tipo, registro}
  const [motivoAnulacion, setMotivoAnulacion] = useState("");
  const [codigoAnulacion, setCodigoAnulacion] = useState("D");

  const [cumpliendo, setCumpliendo] = useState(null); // {tipo, registro}
  const [varsCumplido, setVarsCumplido] = useState({});

  const [tipoManifiesto, setTipoManifiesto] = useState("G");
  const [aplicaFopat, setAplicaFopat] = useState(true);
  const [enviando, setEnviando] = useState(false);

  // Solo ADMIN de plataforma: empresa sobre la que se opera
  const esAdminPlataforma =
    roles.includes("ROLE_ADMIN") || roles.includes("ROLE_SUPER_ADMIN");
  const [empresas, setEmpresas] = useState([]);
  const [empresaSel, setEmpresaSel] = useState(null);

  const notificar = (severity, summary, detail) =>
    toast.current?.show({ severity, summary, detail, life: severity === "success" ? 6000 : 14000 });

  const cargarTodo = useCallback(async () => {
    setLoading(true);
    try {
      const [cred, rem, man, cons, vehs, conds] = await Promise.all([
        RndcService.expedicion.getCredencial(),
        RndcService.expedicion.getRemesas(),
        RndcService.expedicion.getManifiestos(),
        RndcService.expedicion.getConsumo(),
        RndcService.expedicion.getVehiculosEmpresa(),
        RndcService.expedicion.getConductores(),
      ]);
      setCredencial(cred.data);
      if (cred.data) {
        setFormCred((f) => ({
          ...f,
          nitEmpresaTransporte: cred.data.nitEmpresaTransporte || "",
          usuarioWS: cred.data.usuarioWS || "",
          modoPruebas: cred.data.modoPruebas !== false,
        }));
      }
      setRemesas(rem.data || []);
      setManifiestos(man.data || []);
      setConsumo(cons.data || null);
      setVehiculosEmpresa(vehs.data || []);
      setConductores(conds.data || []);
    } catch (e) {
      if (e.response?.status !== 403) {
        notificar("error", "Error", e.response?.data?.message || e.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!puedeExpedir) return;
    if (esAdminPlataforma) {
      RndcService.expedicion
        .getEmpresas()
        .then((r) => setEmpresas(r.data || []))
        .catch(() => setEmpresas([]));
    } else {
      RndcService.expedicion.fijarEmpresa(null);
      cargarTodo();
    }
  }, [puedeExpedir, esAdminPlataforma, cargarTodo]);

  useEffect(() => {
    if (!esAdminPlataforma || !empresaSel) return;
    RndcService.expedicion.fijarEmpresa(empresaSel);
    setFormCred({ nitEmpresaTransporte: "", usuarioWS: "", password: "", modoPruebas: true });
    cargarTodo();
  }, [esAdminPlataforma, empresaSel, cargarTodo]);

  // ═══ Acciones ═══

  const guardarCredencial = async () => {
    if (!formCred.nitEmpresaTransporte || !formCred.usuarioWS || (!formCred.password && !credencial)) {
      return notificar("warn", "Faltan datos", "NIT, usuario y contraseña son obligatorios");
    }
    try {
      const r = await RndcService.expedicion.guardarCredencial(formCred);
      notificar("success", "Credencial guardada", r.message);
      setFormCred((f) => ({ ...f, password: "" }));
      cargarTodo();
    } catch (e) {
      notificar("error", "Error", e.response?.data?.message || e.message);
    }
  };

  const verificarCredencial = async () => {
    setVerificando(true);
    try {
      const r = await RndcService.expedicion.verificarCredencial();
      notificar(
        r.success ? "success" : "error",
        r.success ? "Credencial válida" : "Credencial rechazada",
        r.data?.detalle,
      );
      cargarTodo();
    } catch (e) {
      notificar("error", "Error", e.response?.data?.message || e.message);
    } finally {
      setVerificando(false);
    }
  };

  /** Envío al RNDC: un solo clic a la vez y errores comprensibles */
  const enviar = async (titulo, fn, alExito) => {
    if (enviando) return;
    setEnviando(true);
    try {
      const r = await fn();
      notificar("success", titulo, r.message);
      alExito();
    } catch (e) {
      const d = e.response?.data;
      const mensaje = d?.message || d?.details?.map((x) => x.message).join(". ");
      if (mensaje) notificar("error", "No se realizó", mensaje);
      else
        notificar(
          "warn",
          "Sin confirmación",
          "El RNDC está tardando. Actualice la lista en unos minutos antes de volver a enviar.",
        );
    } finally {
      setEnviando(false);
      cargarTodo();
    }
  };

  const faltaDato = (campos, valores) => {
    const campo = campoFaltante(campos, valores);
    if (campo) notificar("warn", "Falta un dato", campo[1]);
    return !!campo;
  };

  const radicarRemesa = () => {
    if (!consecutivoRemesa) return notificar("warn", "Falta", "Indique el consecutivo de la remesa");
    if (faltaDato(CAMPOS_REMESA, varsRemesa)) return;
    enviar(
      "Remesa radicada",
      () => RndcService.expedicion.expedirRemesa(consecutivoRemesa, varsRemesa),
      () => {
        setShowRemesa(false);
        setConsecutivoRemesa("");
        setVarsRemesa({});
      },
    );
  };

  const radicarManifiesto = () => {
    const vacio = tipoManifiesto === "W";
    const cond = conductores.find((c) => c._id === conductorSeleccionado);
    if (!numManifiesto) return notificar("warn", "Falta", "Indique el consecutivo del manifiesto");
    if (!vacio && !remesasSeleccionadas.length)
      return notificar("warn", "Falta", "Seleccione al menos una remesa radicada");
    if (!placaSeleccionada)
      return notificar("warn", "Falta", "Seleccione el vehículo (placa) de su flota");
    if (!cond) return notificar("warn", "Falta", "Seleccione el conductor");
    if (faltaDato(CAMPOS_MANIFIESTO, varsManifiesto)) return;
    const variables = {
      ...varsManifiesto,
      CODOPERACIONTRANSPORTE: tipoManifiesto,
      NUMPLACA: placaSeleccionada,
      CODIDCONDUCTOR: TIPO_ID_RNDC[cond.tipoId] || "C",
      NUMIDCONDUCTOR: cond.identificacion || "",
      ACEPTACIONELECTRONICA: aceptacionElectronica,
      RETENCIONFOPAT: calcularFopat(varsManifiesto.VALORFLETEPACTADOVIAJE, aplicaFopat),
    };
    enviar(
      "Manifiesto radicado",
      () =>
        RndcService.expedicion.expedirManifiesto(
          numManifiesto,
          vacio ? [] : remesasSeleccionadas,
          variables,
        ),
      () => {
        setShowManifiesto(false);
        setNumManifiesto("");
        setRemesasSeleccionadas([]);
        setVarsManifiesto({});
        setPlacaSeleccionada(null);
        setConductorSeleccionado(null);
      },
    );
  };

  const registrarMaestro = () => {
    const esTercero = showMaestro === "tercero";
    if (!esTercero && !placaMaestro)
      return notificar("warn", "Falta", "Seleccione la placa del vehículo de su flota");
    if (faltaDato(esTercero ? CAMPOS_TERCERO : CAMPOS_VEHICULO, varsMaestro)) return;
    enviar(
      "Registrado en el RNDC",
      () =>
        esTercero
          ? RndcService.expedicion.registrarTercero(varsMaestro)
          : RndcService.expedicion.registrarVehiculo({ ...varsMaestro, NUMPLACA: placaMaestro }),
      () => {
        setShowMaestro(null);
        setVarsMaestro({});
        setPlacaMaestro(null);
      },
    );
  };

  const abrirAnulacion = (tipo, registro) => {
    setMotivoAnulacion("");
    setCodigoAnulacion("D");
    setAnulando({ tipo, registro });
  };

  const confirmarAnulacion = () => {
    if ((motivoAnulacion || "").trim().length < 5)
      return notificar("warn", "Motivo requerido", "Explique la anulación (mínimo 5 caracteres)");
    const { tipo, registro } = anulando;
    const anular =
      tipo === "remesa"
        ? RndcService.expedicion.anularRemesa
        : RndcService.expedicion.anularManifiesto;
    enviar(
      "Anulación radicada",
      () => anular(registro._id, motivoAnulacion, codigoAnulacion),
      () => setAnulando(null),
    );
  };

  const abrirCumplido = (tipo, registro) => {
    const d = registro.datos || {};
    setVarsCumplido(
      tipo === "remesa"
        ? { CANTIDADCARGADA: String(d.CANTIDADCARGADA ?? "") }
        : { RETENCIONFUENTEMANIFIESTO: String(d.RETENCIONFUENTEMANIFIESTO ?? "") },
    );
    setCumpliendo({ tipo, registro });
  };

  // Valor final = pactado + adicionales; la FOPAT se recalcula sobre ese valor
  const datosCumplido = cumpliendo?.registro?.datos || {};
  const valorFinal =
    (Number(datosCumplido.VALORFLETEPACTADOVIAJE) || 0) +
    (Number(varsCumplido.VALORADICIONALHORASCARGUE) || 0) +
    (Number(varsCumplido.VALORADICIONALHORASDESCARGUE) || 0);
  const fopatFinal = calcularFopat(valorFinal, Number(datosCumplido.RETENCIONFOPAT) > 0);

  const confirmarCumplido = () => {
    const { tipo, registro } = cumpliendo;
    const esRemesa = tipo === "remesa";
    if (faltaDato(esRemesa ? CAMPOS_CUMPLIR_REMESA : CAMPOS_CUMPLIR_MANIFIESTO, varsCumplido)) return;
    enviar(
      "Cumplido radicado",
      () =>
        esRemesa
          ? RndcService.expedicion.cumplirRemesa(registro._id, {
              ...varsCumplido,
              TIPOCUMPLIDOREMESA: "C",
              UNIDADMEDIDACAPACIDAD: datosCumplido.UNIDADMEDIDACAPACIDAD || "1",
            })
          : RndcService.expedicion.cumplirManifiesto(registro._id, {
              ...varsCumplido,
              TIPOCUMPLIDOMANIFIESTO: "C",
              RETENCIONFOPAT: fopatFinal,
            }),
      () => setCumpliendo(null),
    );
  };

  const descargarPdf = async (m) => {
    try {
      const blob = await RndcService.expedicion.getPdfManifiesto(m._id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `manifiesto-${m.numManifiestoCarga}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      // Con responseType blob, el mensaje de error también llega como blob
      let msg = "No fue posible descargar el PDF";
      try {
        msg = JSON.parse(await e.response.data.text()).message || msg;
      } catch {
        /* sin cuerpo legible */
      }
      notificar("error", "PDF del manifiesto", msg);
    }
  };

  const consultarAceptacion = async (m) => {
    try {
      const r = await RndcService.expedicion.consultarAceptacion(m._id);
      notificar("info", "Aceptación electrónica", r.message);
      cargarTodo();
    } catch (e) {
      notificar("error", "Error", e.response?.data?.message || e.message);
    }
  };

  // ═══ Render ═══

  if (!puedeExpedir) {
    return (
      <div className="rndc-page">
        <div className="rndc-wrapper">
          <div className="rndc-restringido">
            <i className="pi pi-lock" style={{ fontSize: 40, color: "var(--accent)" }} />
            <h2 style={{ color: "var(--accent-dark)" }}>Acceso restringido</h2>
            <p style={{ color: "var(--text-secondary)" }}>
              La expedición de manifiestos está disponible únicamente para el
              administrador de la empresa. Si necesita acceso, contacte a Asegurar Ltda.
            </p>
            <Button label="Volver al Dashboard" icon="pi pi-arrow-left" onClick={() => navigate("/rndc/dashboard")} />
          </div>
        </div>
      </div>
    );
  }

  const ambiente = credencial?.modoPruebas === false ? "PRODUCCIÓN" : "PRUEBAS";
  const ambienteDoc = ambiente === "PRUEBAS" ? "PRUEBAS" : "PRODUCCION";
  const embarcadas = new Set(
    manifiestos
      .filter((m) => ["RADICADO", "ACEPTADO", "CUMPLIDO"].includes(m.estado))
      .flatMap((m) => m.consecutivosRemesas || []),
  );
  // Radicadas en el ambiente actual y sin manifiesto vigente (salvo trasbordo)
  const remesasRadicadas = remesas.filter(
    (r) =>
      r.estado === "RADICADA" &&
      r.ambiente === ambienteDoc &&
      (!embarcadas.has(r.consecutivoRemesa) || varsManifiesto.MANNROMANIFIESTOTRANSBORDO),
  );

  const opcionesPlacas = vehiculosEmpresa.map((v) => ({ label: v.placa, value: v.placa }));
  const opcionesConductores = conductores.map((c) => ({
    label: `${[c.nombres, c.apellidos].filter(Boolean).join(" ")} — ${c.tipoId || "CC"} ${c.identificacion}`,
    value: c._id,
  }));

  const tagEstado = (row) => (
    <Tag value={row.estado} severity={ESTADO_SEVERITY[row.estado] || "secondary"} />
  );

  return (
    <div className="rndc-page">
      <Toast ref={toast} />
      <div className="rndc-wrapper">
        <div className="rndc-header">
          <div>
            <span className="rndc-badge">RNDC · Ministerio de Transporte</span>
            <h1>Expedición de Manifiestos</h1>
            <div className="rndc-sub">
              {userData.persona} · Ambiente:{" "}
              <b style={{ color: ambiente === "PRUEBAS" ? "#ffd54f" : "#a5d6a7" }}>{ambiente}</b>
              {consumo?.actual && (
                <> · Manifiestos este mes: <b>{consumo.actual.manifiestosExpedidos}</b></>
              )}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button label="Dashboard" icon="pi pi-chart-bar" outlined onClick={() => navigate("/rndc/dashboard")} />
            <Button label="Salir" icon="pi pi-sign-out" severity="secondary" outlined onClick={logout} />
          </div>
        </div>

        {esAdminPlataforma && (
          <div className="rndc-field" style={{ maxWidth: 460, marginBottom: 16 }}>
            <label htmlFor="exp-empresa">Empresa (solo administradores)</label>
            <Dropdown
              inputId="exp-empresa"
              value={empresaSel}
              options={empresas.map((e) => ({ value: e._id, label: `${e.razonSocial} — ${e.nit}` }))}
              onChange={(e) => setEmpresaSel(e.value)}
              placeholder="Seleccione la empresa"
              filter
            />
          </div>
        )}

        <div className="rndc-aviso">
          Disponible para vehículos con <b>GPS Cellvi activo</b>. Orden del proceso:{" "}
          <b>1)</b> registrar terceros y vehículos, <b>2)</b> expedir la remesa,{" "}
          <b>3)</b> expedir el manifiesto, <b>4)</b> cumplir la remesa y <b>5)</b>{" "}
          cumplir el manifiesto. El RNDC bloquea nuevas expediciones cuando los
          cumplidos vencidos superan el 20 % de los manifiestos del último mes.
        </div>

        {!credencial && !loading && (!esAdminPlataforma || empresaSel) && RNDC_EXPEDICION_HABILITADA && (
          <div className="rndc-aviso">
            <b>Configure primero la credencial RNDC de su empresa</b> (pestaña
            Configuración). Debe ser un usuario RNDC de rol <b>Empresa de Transporte</b>:
            con uno de Generador de Carga el RNDC rechaza la expedición.
          </div>
        )}

        {!RNDC_EXPEDICION_HABILITADA && (
          <div className="rndc-aviso">
            <b>Módulo en habilitación.</b> La expedición de remesas y manifiestos
            estará disponible cuando el Ministerio de Transporte active la cuenta
            con rol de Empresa de Transporte. Mientras tanto la configuración de
            credenciales permanece deshabilitada.
          </div>
        )}

        <div className="rndc-tabs">
          {[
            ["manifiestos", "Manifiestos"],
            ["remesas", "Remesas"],
            ["maestros", "Terceros y Vehículos"],
            ["consumo", "Consumo"],
            // Configuración de credencial: oculta mientras la expedición esté
            // deshabilitada (ver src/config/featureFlags.js).
            ...(RNDC_EXPEDICION_HABILITADA
              ? [["configuracion", "Configuración"]]
              : []),
          ].map(([id, label]) => (
            <button
              key={id}
              className={`rndc-tab ${activeTab === id ? "active" : ""}`}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ═══ MANIFIESTOS ═══ */}
        {activeTab === "manifiestos" && (
          <div className="rndc-card">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 15, flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>Manifiestos expedidos</h3>
              <Button
                label="Expedir Manifiesto"
                icon="pi pi-plus"
                disabled={!credencial}
                onClick={() => setShowManifiesto(true)}
              />
            </div>
            <DataTable value={manifiestos} loading={loading} paginator rows={10} emptyMessage="Sin manifiestos aún" size="small" stripedRows>
              <Column field="numManifiestoCarga" header="Consecutivo" sortable />
              <Column body={tagEstado} header="Estado" />
              <Column field="ingresoid" header="Radicado RNDC" />
              <Column field="consecutivosRemesas" header="Remesas" body={(r) => (r.consecutivosRemesas || []).join(", ")} />
              <Column field="ambiente" header="Ambiente" />
              <Column
                field="fechaRadicacion"
                header="Radicado el"
                body={(r) => (r.fechaRadicacion ? new Date(r.fechaRadicacion).toLocaleString("es-CO") : "—")}
              />
              <Column field="ultimoError" header="Último error" body={(r) => r.ultimoError || "—"} />
              <Column
                header="Acciones"
                body={(r) => (
                  <div style={{ display: "flex", gap: 6 }}>
                    {r.estado === "RADICADO" && (
                      <Button size="small" text icon="pi pi-verified" tooltip="Consultar aceptación electrónica" onClick={() => consultarAceptacion(r)} />
                    )}
                    {r.ingresoid && r.ambiente === "PRODUCCION" && r.estado !== "ANULADO" && (
                      <Button size="small" text icon="pi pi-file-pdf" tooltip="Descargar PDF oficial" aria-label="Descargar PDF oficial" onClick={() => descargarPdf(r)} />
                    )}
                    {["RADICADO", "ACEPTADO"].includes(r.estado) && (
                      <>
                        <Button size="small" text severity="success" icon="pi pi-check-circle" tooltip="Cumplir manifiesto" aria-label="Cumplir manifiesto" onClick={() => abrirCumplido("manifiesto", r)} />
                        <Button size="small" text severity="danger" icon="pi pi-ban" tooltip="Anular" aria-label="Anular manifiesto" onClick={() => abrirAnulacion("manifiesto", r)} />
                      </>
                    )}
                  </div>
                )}
              />
            </DataTable>
          </div>
        )}

        {/* ═══ REMESAS ═══ */}
        {activeTab === "remesas" && (
          <div className="rndc-card">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 15, flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>Remesas terrestres de carga</h3>
              <Button label="Expedir Remesa" icon="pi pi-plus" disabled={!credencial} onClick={() => setShowRemesa(true)} />
            </div>
            <DataTable value={remesas} loading={loading} paginator rows={10} emptyMessage="Sin remesas aún" size="small" stripedRows>
              <Column field="consecutivoRemesa" header="Consecutivo" sortable />
              <Column body={tagEstado} header="Estado" />
              <Column field="ingresoid" header="Radicado RNDC" />
              <Column field="ambiente" header="Ambiente" />
              <Column
                field="fechaRadicacion"
                header="Radicada el"
                body={(r) => (r.fechaRadicacion ? new Date(r.fechaRadicacion).toLocaleString("es-CO") : "—")}
              />
              <Column field="ultimoError" header="Último error" body={(r) => r.ultimoError || "—"} />
              <Column
                header="Acciones"
                body={(r) =>
                  r.estado === "RADICADA" ? (
                    <div style={{ display: "flex", gap: 6 }}>
                      <Button size="small" text severity="success" icon="pi pi-check-circle" tooltip="Cumplir remesa" aria-label="Cumplir remesa" onClick={() => abrirCumplido("remesa", r)} />
                      <Button size="small" text severity="danger" icon="pi pi-ban" tooltip="Anular" aria-label="Anular remesa" onClick={() => abrirAnulacion("remesa", r)} />
                    </div>
                  ) : null
                }
              />
            </DataTable>
          </div>
        )}

        {/* ═══ MAESTROS ═══ */}
        {activeTab === "maestros" && (
          <div className="rndc-card">
            <h3 style={{ marginTop: 0 }}>Maestros del RNDC</h3>
            <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>
              Antes de expedir, los conductores, titulares, remitentes/destinatarios
              (terceros) y los vehículos deben existir en el RNDC. Solo se registran
              una vez, o cuando cambie su información.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Button label="Registrar Tercero" icon="pi pi-user-plus" disabled={!credencial} onClick={() => { setVarsMaestro({}); setShowMaestro("tercero"); }} />
              <Button label="Registrar Vehículo" icon="pi pi-truck" disabled={!credencial} onClick={() => { setVarsMaestro({}); setPlacaMaestro(null); setShowMaestro("vehiculo"); }} outlined />
            </div>
          </div>
        )}

        {/* ═══ CONSUMO ═══ */}
        {activeTab === "consumo" && (
          <>
            <div className="rndc-stats">
              <div className="rndc-stat">
                <h3>Manifiestos este mes</h3>
                <div className="rndc-stat-valor">{consumo?.actual?.manifiestosExpedidos ?? 0}</div>
              </div>
              <div className="rndc-stat">
                <h3>Remesas este mes</h3>
                <div className="rndc-stat-valor">{consumo?.actual?.remesasExpedidas ?? 0}</div>
              </div>
              <div className="rndc-stat">
                <h3>Anulaciones</h3>
                <div className="rndc-stat-valor">{consumo?.actual?.anulaciones ?? 0}</div>
              </div>
              <div className="rndc-stat">
                <h3>En ambiente de pruebas</h3>
                <div className="rndc-stat-valor">
                  {(consumo?.actual?.manifiestosPruebas ?? 0) + (consumo?.actual?.remesasPruebas ?? 0)}
                </div>
              </div>
            </div>
            <div className="rndc-card">
              <h3 style={{ marginTop: 0 }}>Histórico mensual</h3>
              <DataTable value={consumo?.historico || []} size="small" stripedRows emptyMessage="Sin consumos registrados">
                <Column field="periodo" header="Periodo" sortable />
                <Column field="manifiestosExpedidos" header="Manifiestos" />
                <Column field="remesasExpedidas" header="Remesas" />
                <Column field="anulaciones" header="Anulaciones" />
                <Column field="manifiestosPruebas" header="Manif. pruebas" />
                <Column field="remesasPruebas" header="Rem. pruebas" />
              </DataTable>
            </div>
          </>
        )}

        {/* ═══ CONFIGURACIÓN ═══ */}
        {RNDC_EXPEDICION_HABILITADA && activeTab === "configuracion" && (
          <div className="rndc-card">
            <h3 style={{ marginTop: 0 }}>Credencial RNDC de la empresa</h3>
            <div className="rndc-aviso">
              La expedición se hace <b>en nombre de su empresa de transporte</b> con su
              usuario del Web Service del RNDC. Recomendamos crear un{" "}
              <b>usuario dependiente</b> en rndc.mintransporte.gov.co dedicado a la
              plataforma. La contraseña se guarda <b>cifrada</b> y nunca se muestra.
            </div>
            <div className="rndc-grid" style={{ maxWidth: 900 }}>
              <div className="rndc-field">
                <label>NIT empresa de transporte (con dígito de verificación)</label>
                <InputText
                  value={formCred.nitEmpresaTransporte}
                  onChange={(e) => setFormCred({ ...formCred, nitEmpresaTransporte: e.target.value.replace(/\D/g, "") })}
                  placeholder="Ej: 9003010078"
                />
              </div>
              <div className="rndc-field">
                <label>Usuario Web Service RNDC</label>
                <InputText
                  value={formCred.usuarioWS}
                  onChange={(e) => setFormCred({ ...formCred, usuarioWS: e.target.value })}
                  placeholder="usuario@empresa"
                />
              </div>
              <div className="rndc-field">
                <label>Contraseña</label>
                <Password
                  value={formCred.password}
                  onChange={(e) => setFormCred({ ...formCred, password: e.target.value })}
                  feedback={false}
                  toggleMask
                  placeholder={credencial ? "Guardada: escriba solo si cambió" : "Contraseña del WS"}
                />
              </div>
              <div className="rndc-field">
                <label>Ambiente de pruebas del Ministerio</label>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <InputSwitch
                    checked={formCred.modoPruebas}
                    onChange={(e) => setFormCred({ ...formCred, modoPruebas: e.value })}
                  />
                  <span style={{ fontSize: 13, color: formCred.modoPruebas ? "#f57c00" : "var(--green)", fontWeight: 600 }}>
                    {formCred.modoPruebas ? "PRUEBAS (recomendado hasta validar)" : "PRODUCCIÓN (registros reales)"}
                  </span>
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 20, flexWrap: "wrap" }}>
              <Button label="Guardar credencial" icon="pi pi-save" onClick={guardarCredencial} />
              <Button
                label="Probar credencial contra el RNDC"
                icon="pi pi-shield"
                outlined
                loading={verificando}
                disabled={!credencial}
                onClick={verificarCredencial}
              />
            </div>
            {credencial?.ultimaVerificacion && (
              <p style={{ fontSize: 13, marginTop: 15, color: credencial.ultimaVerificacionOk ? "var(--green)" : "#e53935" }}>
                Última verificación: {new Date(credencial.ultimaVerificacion).toLocaleString("es-CO")} —{" "}
                {credencial.ultimaVerificacionOk ? "válida" : `rechazada: ${credencial.ultimaVerificacionError}`}
              </p>
            )}
          </div>
        )}

        {/* ═══ DIALOGO: REMESA ═══ */}
        <Dialog header="Expedir Remesa Terrestre de Carga (proceso 3 RNDC)" visible={showRemesa} style={{ width: "min(950px, 95vw)" }} modal onHide={() => setShowRemesa(false)}>
          <div className="rndc-aviso">
            Ambiente actual: <b>{ambiente}</b>. El NIT de rastreo GPS de Asegurar se
            agrega automáticamente a la remesa.
          </div>
          <div className="rndc-field" style={{ maxWidth: 300, marginBottom: 14 }}>
            <label>Consecutivo de la remesa *</label>
            <InputText value={consecutivoRemesa} onChange={(e) => setConsecutivoRemesa(soloAlfanumerico(e.target.value))} maxLength={15} placeholder="Ej: 0001 (máximo 15)" />
          </div>
          <FormVariables campos={CAMPOS_REMESA} valores={varsRemesa} onChange={(k, v) => setVarsRemesa({ ...varsRemesa, [k]: v })} />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
            <Button label="Cancelar" text onClick={() => setShowRemesa(false)} />
            <Button label="Radicar en el RNDC" icon="pi pi-send" loading={enviando} onClick={radicarRemesa} />
          </div>
        </Dialog>

        {/* ═══ DIALOGO: MANIFIESTO ═══ */}
        <Dialog header="Expedir Manifiesto de Carga (proceso 4 RNDC)" visible={showManifiesto} style={{ width: "min(950px, 95vw)" }} modal onHide={() => setShowManifiesto(false)}>
          <div className="rndc-aviso">
            Ambiente actual: <b>{ambiente}</b>. Solo puede asociar remesas ya
            radicadas. {remesasRadicadas.length === 0 && <b>No tiene remesas radicadas: expida primero la remesa.</b>}
          </div>
          <div className="rndc-grid" style={{ marginBottom: 14 }}>
            <div className="rndc-field">
              <label>Consecutivo del manifiesto *</label>
              <InputText value={numManifiesto} onChange={(e) => setNumManifiesto(soloAlfanumerico(e.target.value))} maxLength={15} placeholder="Ej: 0001 (máximo 15)" />
            </div>
            <div className="rndc-field">
              <label htmlFor="tipo-manifiesto">Tipo de manifiesto *</label>
              <Dropdown
                inputId="tipo-manifiesto"
                value={tipoManifiesto}
                options={OPC_TIPO_MANIFIESTO}
                onChange={(e) => setTipoManifiesto(e.value)}
              />
            </div>
            <div className="rndc-field">
              <label>Remesas a asociar {tipoManifiesto === "W" ? "(no aplica)" : "*"}</label>
              <MultiSelect
                disabled={tipoManifiesto === "W"}
                value={remesasSeleccionadas}
                options={remesasRadicadas.map((r) => ({ label: `${r.consecutivoRemesa} (radicado ${r.ingresoid})`, value: r.consecutivoRemesa }))}
                onChange={(e) => setRemesasSeleccionadas(e.value)}
                placeholder="Seleccione remesas radicadas"
                display="chip"
              />
            </div>
            <div className="rndc-field">
              <label>Vehículo (placa de su flota) *</label>
              <Dropdown
                value={placaSeleccionada}
                options={opcionesPlacas}
                onChange={(e) => setPlacaSeleccionada(e.value)}
                placeholder={opcionesPlacas.length ? "Seleccione la placa" : "Su empresa no tiene vehículos registrados"}
                filter
                showClear
              />
              <small>Solo vehículos con GPS Cellvi activo</small>
            </div>
            <div className="rndc-field">
              <label>Conductor *</label>
              <Dropdown
                value={conductorSeleccionado}
                options={opcionesConductores}
                onChange={(e) => setConductorSeleccionado(e.value)}
                placeholder={opcionesConductores.length ? "Seleccione el conductor" : "Sin conductores registrados"}
                filter
                showClear
              />
              <small>Conductores registrados de su empresa</small>
            </div>
            <div className="rndc-field">
              <label>Aceptación electrónica</label>
              <Dropdown
                value={aceptacionElectronica}
                options={[
                  { label: "SÍ (titular/conductor firma electrónicamente)", value: "SI" },
                  { label: "NO", value: "NO" },
                ]}
                onChange={(e) => setAceptacionElectronica(e.value)}
              />
            </div>
          </div>
          <FormVariables campos={CAMPOS_MANIFIESTO} valores={varsManifiesto} onChange={(k, v) => setVarsManifiesto({ ...varsManifiesto, [k]: v })} />
          <div className="rndc-aviso" style={{ marginTop: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <InputSwitch inputId="fopat" checked={aplicaFopat} onChange={(e) => setAplicaFopat(e.value)} />
            <label htmlFor="fopat">
              El vehículo tiene peso bruto vehicular mayor a 10,5 toneladas. Retención
              FOPAT (0,1 %):{" "}
              <b>{pesos(calcularFopat(varsManifiesto.VALORFLETEPACTADOVIAJE, aplicaFopat))}</b>
            </label>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
            <Button label="Cancelar" text onClick={() => setShowManifiesto(false)} />
            <Button label="Radicar en el RNDC" icon="pi pi-send" loading={enviando} onClick={radicarManifiesto} />
          </div>
        </Dialog>

        {/* ═══ DIALOGO: MAESTRO ═══ */}
        <Dialog
          header={showMaestro === "tercero" ? "Registrar Tercero en el RNDC (proceso 11)" : "Registrar Vehículo en el RNDC (proceso 12)"}
          visible={!!showMaestro}
          style={{ width: "min(950px, 95vw)" }}
          modal
          onHide={() => setShowMaestro(null)}
        >
          {showMaestro === "vehiculo" && (
            <div className="rndc-field" style={{ maxWidth: 320, marginBottom: 14 }}>
              <label>Placa (vehículo de su flota) *</label>
              <Dropdown
                value={placaMaestro}
                options={opcionesPlacas}
                onChange={(e) => setPlacaMaestro(e.value)}
                placeholder={opcionesPlacas.length ? "Seleccione la placa" : "Su empresa no tiene vehículos registrados"}
                filter
                showClear
              />
              <small>Solo vehículos con GPS Cellvi activo</small>
            </div>
          )}
          <FormVariables
            campos={showMaestro === "tercero" ? CAMPOS_TERCERO : CAMPOS_VEHICULO}
            valores={varsMaestro}
            onChange={(k, v) => setVarsMaestro({ ...varsMaestro, [k]: v })}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
            <Button label="Cancelar" text onClick={() => setShowMaestro(null)} />
            <Button label="Registrar en el RNDC" icon="pi pi-send" loading={enviando} onClick={registrarMaestro} />
          </div>
        </Dialog>

        {/* ═══ DIALOGO: CUMPLIDO ═══ */}
        <Dialog
          header={`Cumplir ${cumpliendo?.tipo === "remesa" ? "remesa" : "manifiesto"} ${cumpliendo?.registro?.consecutivoRemesa || cumpliendo?.registro?.numManifiestoCarga || ""}`}
          visible={!!cumpliendo}
          style={{ width: "min(800px, 95vw)" }}
          modal
          onHide={() => setCumpliendo(null)}
        >
          <div className="rndc-aviso">
            {cumpliendo?.tipo === "remesa"
              ? "Reporta la entrega real de la mercancía. Los demás tiempos los toma el RNDC del monitoreo GPS."
              : "Cierra el viaje y liquida los valores finales. Antes deben estar cumplidas todas sus remesas."}{" "}
            Si el viaje se suspendió, regístrelo en el portal del RNDC.
          </div>
          <FormVariables
            campos={cumpliendo?.tipo === "remesa" ? CAMPOS_CUMPLIR_REMESA : CAMPOS_CUMPLIR_MANIFIESTO}
            valores={varsCumplido}
            onChange={(k, v) => setVarsCumplido({ ...varsCumplido, [k]: v })}
          />
          {cumpliendo?.tipo === "manifiesto" && (
            <p style={{ fontSize: 13, marginTop: 14 }}>
              Valor final: <b>{pesos(valorFinal)}</b> · FOPAT final: <b>{pesos(fopatFinal)}</b>
            </p>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
            <Button label="Cancelar" text onClick={() => setCumpliendo(null)} />
            <Button label="Cumplir en el RNDC" icon="pi pi-check-circle" severity="success" loading={enviando} onClick={confirmarCumplido} />
          </div>
        </Dialog>

        {/* ═══ DIALOGO: ANULACIÓN ═══ */}
        <Dialog
          header={`Anular ${anulando?.tipo === "remesa" ? "remesa" : "manifiesto"} ${anulando?.registro?.consecutivoRemesa || anulando?.registro?.numManifiestoCarga || ""}`}
          visible={!!anulando}
          style={{ width: "min(500px, 95vw)" }}
          modal
          onHide={() => setAnulando(null)}
        >
          <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            La anulación se radica ante el RNDC y no se puede deshacer;
            ese consecutivo no podrá volver a usarse.
          </p>
          <div className="rndc-field">
            <label htmlFor="cod-anulacion">Causa *</label>
            <Dropdown
              inputId="cod-anulacion"
              value={codigoAnulacion}
              options={anulando?.tipo === "remesa" ? OPC_MOTIVO_REMESA : OPC_MOTIVO_MANIFIESTO}
              onChange={(e) => setCodigoAnulacion(e.value)}
            />
            <label>Explicación *</label>
            <InputText value={motivoAnulacion} onChange={(e) => setMotivoAnulacion(e.target.value)} placeholder="Mínimo 5 caracteres" />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
            <Button label="Cancelar" text onClick={() => setAnulando(null)} />
            <Button label="Anular en el RNDC" icon="pi pi-ban" loading={enviando} severity="danger" onClick={confirmarAnulacion} />
          </div>
        </Dialog>
      </div>
    </div>
  );
}
