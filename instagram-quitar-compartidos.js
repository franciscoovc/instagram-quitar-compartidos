/*
 * Instagram – Quitar compartidos (reposts) en masa
 * Inspirado en davidarroyo1234/InstagramUnfollowers (script de consola).
 * https://github.com/franciscoovc/instagram-quitar-compartidos
 *
 * USO:
 *   1. Entra a https://www.instagram.com/TU_USUARIO/reposts/ con tu sesión iniciada.
 *   2. Abre la consola (Ctrl+Shift+J en Windows / Cmd+Opt+J en Mac), pega todo y Enter.
 *   3. "1 · Escanear" junta tus compartidos.
 *   4. "3 · Quitar seleccionados". (Prueba primero con 2 o 3.)
 *   "2 · Aprender" solo hace falta si el modo directo falla (Instagram cambió algo).
 *
 * El progreso se guarda en tu navegador: si recargas o Instagram te limita,
 * vuelve a pegar el script y presiona "Continuar".
 *
 * Úsalo bajo tu propio riesgo: no está afiliado a Instagram y automatizar acciones
 * puede causar bloqueos temporales. Respeta las pausas.
 */
(() => {
  "use strict";

  if (window.__iqcLoaded) { alert("El script ya está cargado. Recarga la página para reiniciarlo."); return; }
  if (location.hostname !== "www.instagram.com") { alert("Ejecútalo en www.instagram.com"); return; }
  window.__iqcLoaded = true;

  // ── Configuración ──────────────────────────────────────────────────────────
  const CFG = {
    delayEntre: 5000,      // ms entre cada compartido quitado (+ aleatorio 0–40%)
    pausaCada: 10,         // cada N quitados...
    pausaLarga: 120000,    // ...espera esto (ms)
    scrollSinCambios: 6,   // rondas de scroll sin nuevos posts para terminar el escaneo
    // Headers del cliente web (mismos valores que usa InstagramUnfollowers, dic 2026)
    appId: "936619743392459",
    asbdId: "359341",
    // Acción que usa instagram.com para quitar un compartido (dic 2026).
    // Si Instagram la cambia, el modo directo falla y se usa "2 · Aprender".
    docIdQuitar: "40277763751837685",
    nombreQuitar: "usePolarisDeleteMediaRepostByMediaIDMutation",
  };

  // ── Utilidades ─────────────────────────────────────────────────────────────
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const getCookie = n => { const p = `; ${document.cookie}`.split(`; ${n}=`); return p.length === 2 ? p.pop().split(";").shift() : null; };
  const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const shortcodeAPk = sc => { let n = 0n; for (const c of sc) n = n * 64n + BigInt(ALFABETO.indexOf(c)); return n.toString(); };
  const parseJsonSeguro = txt => { try { return JSON.parse(txt.replace(/^for \(;;\);/, "")); } catch { return null; } };
  const variablesDe = body => { try { return JSON.parse(new URLSearchParams(body).get("variables")); } catch { return null; } };

  const viewerId = getCookie("ds_user_id");
  if (!viewerId || !getCookie("csrftoken")) { alert("No encontré tu sesión (ds_user_id / csrftoken). Inicia sesión y recarga."); return; }

  // ── Guardado del progreso (localStorage, por cuenta) ───────────────────────
  const KEY_ITEMS = `iqc_items_${viewerId}`;
  const KEY_PLANTILLA = `iqc_plantilla_${viewerId}`;
  const guardar = () => {
    try {
      localStorage.setItem(KEY_ITEMS, JSON.stringify([...S.items.values()]));
      if (S.plantilla) localStorage.setItem(KEY_PLANTILLA, JSON.stringify(S.plantilla));
    } catch (e) { console.warn("[IQC] No pude guardar el progreso:", e); }
  };
  const cargarGuardado = () => {
    try {
      const items = JSON.parse(localStorage.getItem(KEY_ITEMS) || "[]");
      for (const it of items) {
        if (it.estado === "bloqueado") it.estado = "pendiente";
        S.items.set(it.shortcode, it);
      }
      S.plantilla = JSON.parse(localStorage.getItem(KEY_PLANTILLA) || "null");
    } catch { /* datos dañados: se ignoran */ }
  };
  const borrarGuardado = () => {
    if (!confirm("¿Borrar la lista y el progreso guardados? (No afecta tu cuenta de Instagram)")) return;
    localStorage.removeItem(KEY_ITEMS); localStorage.removeItem(KEY_PLANTILLA);
    S.items.clear(); S.plantilla = null; S.modoDirecto = "pendiente";
    log("Datos guardados borrados.");
    render();
  };

  // ── Estado ─────────────────────────────────────────────────────────────────
  const S = {
    items: new Map(),       // shortcode -> {shortcode, pk, href, thumb, estado, sel}
    aprendiendo: false,
    capturas: [],           // POSTs capturados en modo aprendizaje
    plantilla: null,        // petición aprendida {url, headers, body, vars, nombre}
    modoDirecto: "pendiente", // "pendiente" | "ok" | "falló"
    corriendo: false,
    detener: false,
  };

  // ── Tokens de la sesión web (fb_dtsg, lsd) y actor_id ─────────────────────
  // Se leen de la página, como hace InstagramUnfollowers (utils.ts).
  let tokensCache = null;
  function desdeHtml(html) {
    const fbDtsg = /"DTSGInitialData",\[\],\{"token":"([^"]+)"/.exec(html)?.[1] ?? /"dtsg":\{"token":"([^"]+)"/.exec(html)?.[1];
    const lsd = /"LSD",\[\],\{"token":"([^"]+)"/.exec(html)?.[1];
    const actor = /"IG_USER_EIMU":"(\d+)"/.exec(html)?.[1] ?? /"actorID":"(\d+)"/.exec(html)?.[1];
    return { fbDtsg, lsd, actor };
  }
  async function obtenerTokens() {
    if (tokensCache) return tokensCache;
    let t = {};
    try {
      const req = window.require;
      if (typeof req === "function") {
        t.fbDtsg = req("DTSGInitialData")?.token;
        t.lsd = req("LSD")?.token;
        const u = req("CurrentUserInitialData") || {};
        t.actor = u.IG_USER_EIMU || (/^1784\d+$/.test(String(u.ACCOUNT_ID || "")) ? String(u.ACCOUNT_ID) : undefined);
      }
    } catch { /* registro de módulos no disponible */ }
    const faltan = () => !t.fbDtsg || !t.lsd || !t.actor;
    if (faltan()) { const h = desdeHtml(document.documentElement.innerHTML); t = { fbDtsg: t.fbDtsg || h.fbDtsg, lsd: t.lsd || h.lsd, actor: t.actor || h.actor }; }
    if (faltan()) {
      try {
        const h = desdeHtml(await (await fetchOriginal("https://www.instagram.com/", { credentials: "include" })).text());
        t = { fbDtsg: t.fbDtsg || h.fbDtsg, lsd: t.lsd || h.lsd, actor: t.actor || h.actor };
      } catch { /* sin red */ }
    }
    // Si ya se aprendió una petición, de ahí sale el actor_id seguro.
    if (!t.actor && S.plantilla?.vars?.input?.actor_id) t.actor = String(S.plantilla.vars.input.actor_id);
    if (t.fbDtsg && t.lsd) tokensCache = t;
    return t;
  }
  const jazoest = s => { let n = 0; for (let i = 0; i < s.length; i++) n += s.charCodeAt(i); return `2${n}`; };

  // Arma la petición "directa" (sin aprender) igual a la que manda instagram.com.
  async function plantillaDirecta() {
    const t = await obtenerTokens();
    if (!t.fbDtsg || !t.lsd || !t.actor) return null;
    const vars = { input: { actor_id: t.actor, client_mutation_id: "1", media_id: "0" } };
    const body = new URLSearchParams({
      av: t.actor, __d: "www", __user: "0", __a: "1", __comet_req: "7",
      fb_dtsg: t.fbDtsg, jazoest: jazoest(t.fbDtsg), lsd: t.lsd,
      fb_api_caller_class: "RelayModern", fb_api_req_friendly_name: CFG.nombreQuitar,
      server_timestamps: "true", variables: JSON.stringify(vars), doc_id: CFG.docIdQuitar,
    }).toString();
    return {
      url: "https://www.instagram.com/api/graphql", body, vars, nombre: CFG.nombreQuitar, directa: true,
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-fb-friendly-name": CFG.nombreQuitar,
        "x-ig-app-id": CFG.appId,
        "x-asbd-id": CFG.asbdId,
        "x-fb-lsd": t.lsd,
      },
    };
  }

  // ── Captura de peticiones (fetch + XHR) para el modo aprendizaje ───────────
  const bodyATexto = b => {
    if (b == null) return "";
    if (typeof b === "string") return b;
    if (b instanceof URLSearchParams) return b.toString();
    if (b instanceof FormData) return new URLSearchParams([...b.entries()].filter(([, v]) => typeof v === "string")).toString();
    return null; // blobs/streams: no se pueden reproducir
  };
  const registrar = (method, url, headers, body) => {
    if (!S.aprendiendo || String(method).toUpperCase() !== "POST") return;
    const texto = bodyATexto(body);
    if (texto === null) return;
    S.capturas.push({ method: "POST", url: new URL(url, location.origin).href, headers: { ...headers }, body: texto, t: Date.now() });
    revisarCapturas();
  };

  const fetchOriginal = window.fetch;
  window.fetch = function (input, init = {}) {
    try {
      const url = typeof input === "string" ? input : input.url;
      const method = init.method || (input && input.method) || "GET";
      const h = {};
      new Headers(init.headers || (input && input.headers) || {}).forEach((v, k) => (h[k] = v));
      registrar(method, url, h, init.body);
    } catch (e) { /* nunca romper la página */ }
    return fetchOriginal.apply(this, arguments);
  };
  const xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.send, xh = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (m, u) { this.__iqc = { m, u, h: {} }; return xo.apply(this, arguments); };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) { if (this.__iqc) this.__iqc.h[k.toLowerCase()] = v; return xh.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) { try { if (this.__iqc) registrar(this.__iqc.m, this.__iqc.u, this.__iqc.h, b); } catch (e) {} return xs.apply(this, arguments); };

  const NOMBRE_QUITAR = /DeleteMediaRepost/i;
  const nombreDe = c => {
    const m = /(?:^|&)fb_api_req_friendly_name=([^&]+)/.exec(c.body);
    return m ? decodeURIComponent(m[1]) : (c.headers["x-fb-friendly-name"] || new URL(c.url).pathname);
  };

  function revisarCapturas() {
    S.vistas = S.capturas.map(nombreDe);
    const c = [...S.capturas].reverse().find(x => NOMBRE_QUITAR.test(nombreDe(x)));
    if (!c) {
      if (S.vistas.some(n => /CreateMediaRepost/i.test(n))) log("Vi que lo COMPARTISTE. Presiona el botón otra vez para QUITARLO.");
      return;
    }
    const vars = variablesDe(c.body);
    const mediaId = vars && vars.input && vars.input.media_id;
    if (!mediaId) { log("Capturé la acción pero no encontré el media_id. Presiona \"Copiar petición\" y mándala al autor."); return; }
    S.plantilla = {
      url: c.url, body: c.body, vars, nombre: nombreDe(c),
      headers: Object.fromEntries(Object.entries(c.headers).filter(([k]) => !/^(cookie|content-length|x-csrftoken)$/i.test(k))),
    };
    S.aprendiendo = false;
    S.modoDirecto = "pendiente";
    const it = [...S.items.values()].find(i => i.pk === String(mediaId));
    if (it) it.estado = "quitado";
    guardar();
    log(`✅ Aprendido: "${S.plantilla.nombre}". Prueba primero con 2 o 3 en el paso 3.`);
    console.log("[IQC] Petición aprendida:", S.plantilla);
    render();
  }

  // ── Paso 1: escanear la pestaña de compartidos ─────────────────────────────
  async function escanear() {
    if (!/\/reposts\/?$/.test(location.pathname)) {
      alert("Primero abre tu pestaña de compartidos: instagram.com/TU_USUARIO/reposts/");
      return;
    }
    S.corriendo = true; render();
    log("Escaneando… (no cambies de pestaña)");
    let sinCambios = 0, antes = -1, nuevos = 0;
    while (sinCambios < CFG.scrollSinCambios && !S.detener) {
      document.querySelectorAll('main a[href*="/p/"], main a[href*="/reel/"]').forEach(a => {
        const m = /\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/.exec(a.getAttribute("href"));
        if (!m || S.items.has(m[1])) return;
        const img = a.querySelector("img");
        S.items.set(m[1], { shortcode: m[1], pk: shortcodeAPk(m[1]), href: a.href, thumb: img ? img.src : "", estado: "pendiente", sel: true });
        nuevos++;
      });
      if (S.items.size === antes) sinCambios++; else { sinCambios = 0; antes = S.items.size; render(); }
      window.scrollTo(0, document.body.scrollHeight);
      await sleep(1200 + Math.random() * 800);
    }
    window.scrollTo(0, 0);
    S.corriendo = false; S.detener = false;
    guardar();
    log(`Encontré ${nuevos} nuevo(s). Total en la lista: ${S.items.size} (${pendientes().length} pendientes).`);
    render();
  }

  // ── Paso 2 (opcional): modo aprendizaje ────────────────────────────────────
  function aprender() {
    S.capturas = [];
    S.aprendiendo = true;
    log("👀 Modo aprendizaje: abre UNO de tus compartidos (en esta misma pestaña) y quítalo con el botón de repost.");
    render();
  }

  async function copiarPeticion() {
    const base = S.plantilla || (S.capturas.length ? { ...S.capturas[S.capturas.length - 1], nota: "sin aprender; última petición vista" } : null);
    if (!base) { alert("Todavía no se ha capturado nada (haz el paso 2)."); return; }
    const P = JSON.parse(JSON.stringify(base));
    P.body = P.body.replace(/((?:^|&)(?:fb_dtsg|lsd|jazoest|av|__user|__hs|__dyn|__csr|__hsi|__spin_t|__spin_r|__rev|__s)=)[^&]*/g, "$1XXX");
    for (const k of Object.keys(P.headers || {})) if (/csrf|claim|lsd|session/i.test(k)) P.headers[k] = "XXX";
    if (P.vars?.input?.actor_id) P.vars.input.actor_id = "XXX";
    P.todasLasPeticiones = S.capturas.map(nombreDe);
    const txt = JSON.stringify(P, null, 2);
    try { await navigator.clipboard.writeText(txt); alert("Copiado (sin tus tokens)."); }
    catch { console.log(txt); alert("No pude copiar solo; lo dejé en la consola."); }
  }

  // ── Paso 3: quitar en masa ─────────────────────────────────────────────────
  let contadorMutacion = 100;
  async function quitarUno(P, it) {
    const vars = JSON.parse(JSON.stringify(P.vars));
    vars.input.media_id = it.pk;
    if ("client_mutation_id" in vars.input) vars.input.client_mutation_id = String(++contadorMutacion);
    const params = new URLSearchParams(P.body);
    params.set("variables", JSON.stringify(vars));
    // Tokens frescos (los de una petición guardada pueden haber caducado)
    const t = await obtenerTokens();
    const headers = { ...P.headers, "x-csrftoken": getCookie("csrftoken") || "" };
    if (t.fbDtsg && params.has("fb_dtsg")) { params.set("fb_dtsg", t.fbDtsg); params.set("jazoest", jazoest(t.fbDtsg)); }
    if (t.lsd && params.has("lsd")) { params.set("lsd", t.lsd); headers["x-fb-lsd"] = t.lsd; }

    const r = await fetchOriginal(P.url, { method: "POST", credentials: "include", body: params.toString(), headers });
    const txt = await r.text();
    const j = parseJsonSeguro(txt);
    if (r.status === 429 || /feedback_required|please wait|rate_limit|try again later/i.test(txt)) return "bloqueado";
    const raiz = j && j.data && Object.values(j.data)[0];
    if (!r.ok || !j || (j.errors && j.errors.length) || raiz == null) {
      console.warn("[IQC] Falló", it.shortcode, r.status, txt.slice(0, 400));
      return "error";
    }
    if (!S.primeraRespuesta) { S.primeraRespuesta = true; console.log("[IQC] Respuesta de ejemplo:", j); }
    return "quitado";
  }

  // Elige la petición a usar: la aprendida si existe; si no, la directa.
  async function elegirPlantilla() {
    if (S.plantilla) return S.plantilla;
    if (S.modoDirecto === "falló") return null;
    const P = await plantillaDirecta();
    if (!P) { S.modoDirecto = "falló"; return null; }
    return P;
  }

  const pendientes = () => [...S.items.values()].filter(i => i.estado !== "quitado");

  async function quitarSeleccionados() {
    const lista = [...S.items.values()].filter(i => i.sel && i.estado !== "quitado");
    if (!lista.length) { alert("No hay compartidos seleccionados."); return; }
    const P = await elegirPlantilla();
    if (!P) {
      alert('No pude preparar el modo directo (Instagram pudo haber cambiado algo). Usa "2 · Aprender": quita un compartido a mano y luego vuelve a intentar.');
      render();
      return;
    }
    if (!confirm(`¿Quitar ${lista.length} compartido(s)? Los posts originales no se borran, solo dejan de estar compartidos en tu perfil.`)) return;
    log(P.directa ? "Modo directo (sin aprender)." : `Usando la petición aprendida "${P.nombre}".`);
    S.corriendo = true; S.detener = false; render();
    let hechos = 0, errores = 0;
    for (const it of lista) {
      if (S.detener) { log("⏹ Detenido. Tu progreso está guardado."); break; }
      try { it.estado = await quitarUno(P, it); } catch (e) { console.warn(e); it.estado = "error"; }
      guardar(); render();
      if (it.estado === "bloqueado") { log("⛔ Instagram limitó las acciones. Tu progreso está guardado: vuelve en unas horas y presiona 3 otra vez."); break; }
      if (it.estado === "error") {
        errores++;
        // Si el modo directo falla desde el primero, Instagram cambió la acción: pedir aprender.
        if (hechos === 0) {
          if (P.directa) S.modoDirecto = "falló";
          else { S.plantilla = null; try { localStorage.removeItem(KEY_PLANTILLA); } catch {} }
          it.estado = "pendiente"; guardar(); render();
          log(P.directa
            ? 'El modo directo no funcionó. Usa "2 · Aprender" (quita uno a mano) y vuelve a presionar 3.'
            : 'La petición aprendida ya no funciona (Instagram cambió algo). Usa "2 · Aprender" otra vez.');
          break;
        }
        if (errores >= 5 && hechos === 0) { log("Demasiados errores seguidos. Revisa la consola ([IQC] Falló)."); break; }
      } else if (it.estado === "quitado") { hechos++; if (P.directa) S.modoDirecto = "ok"; }
      log(`Quitados: ${hechos}/${lista.length}`);
      if (hechos && hechos % CFG.pausaCada === 0) { log(`Quitados: ${hechos}/${lista.length} · pausa de seguridad de ${CFG.pausaLarga / 1000}s…`); await sleep(CFG.pausaLarga); }
      else await sleep(CFG.delayEntre * (1 + Math.random() * 0.4));
    }
    S.corriendo = false; S.detener = false; render();
    if (!/limitó|no funcionó|Detenido|Demasiados/.test($("iqc-log").textContent))
      log(`Listo. Quitados: ${hechos}. Errores: ${[...S.items.values()].filter(i => i.estado === "error").length}. Pendientes: ${pendientes().length}.`);
  }

  // ── Interfaz ───────────────────────────────────────────────────────────────
  const raiz = document.createElement("div");
  raiz.id = "iqc";
  raiz.innerHTML = `
  <style>
    #iqc{position:fixed;top:12px;right:12px;width:390px;max-height:88vh;z-index:999999;background:#111;color:#eee;
      font:13px system-ui,sans-serif;border-radius:12px;box-shadow:0 8px 30px #0008;display:flex;flex-direction:column;overflow:hidden}
    #iqc header{padding:10px 12px;background:#222;display:flex;justify-content:space-between;align-items:center;font-weight:600}
    #iqc .bar{display:flex;gap:6px;flex-wrap:wrap;padding:10px 12px 4px}
    #iqc button{background:#0095f6;color:#fff;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:12px}
    #iqc button:disabled{opacity:.4;cursor:default}
    #iqc button.sec{background:#333}
    #iqc #iqc-resumen{padding:4px 12px;color:#aaa;font-size:12px}
    #iqc #iqc-log{padding:2px 12px 8px;color:#9cf;min-height:18px}
    #iqc ul{list-style:none;margin:0;padding:0 6px 10px;overflow:auto;flex:1}
    #iqc li{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:6px}
    #iqc li:hover{background:#1c1c1c}
    #iqc li img{width:36px;height:36px;object-fit:cover;border-radius:4px;background:#333}
    #iqc li a{color:#eee;flex:1;text-decoration:none;font-family:monospace}
    #iqc .st{font-size:11px;padding:2px 6px;border-radius:10px;background:#333}
    #iqc .st.quitado{background:#1e6e3a}#iqc .st.error{background:#8a2a2a}#iqc .st.bloqueado{background:#a86b00}
  </style>
  <header><span>Quitar compartidos</span><button class="sec" id="iqc-x">✕</button></header>
  <div class="bar">
    <button id="iqc-1">1 · Escanear</button>
    <button class="sec" id="iqc-2">2 · Aprender (si falla)</button>
    <button id="iqc-3">3 · Quitar seleccionados</button>
  </div>
  <div class="bar">
    <button class="sec" id="iqc-all">Marcar todo</button>
    <button class="sec" id="iqc-none">Desmarcar</button>
    <button class="sec" id="iqc-stop">Detener</button>
    <button class="sec" id="iqc-copy">Copiar petición</button>
    <button class="sec" id="iqc-reset">Borrar guardado</button>
  </div>
  <div id="iqc-resumen"></div>
  <div id="iqc-log"></div>
  <ul id="iqc-lista"></ul>`;
  document.body.appendChild(raiz);

  const $ = id => raiz.querySelector("#" + id);
  const log = m => { $("iqc-log").textContent = m; console.log("[IQC]", m); };

  // Dibujar 1000+ elementos en cada cambio es lento: se actualiza en el siguiente frame.
  let renderPendiente = false;
  function render() {
    if (renderPendiente) return;
    renderPendiente = true;
    requestAnimationFrame(() => { renderPendiente = false; dibujar(); });
  }
  function dibujar() {
    const total = S.items.size, quitados = total - pendientes().length;
    $("iqc-1").disabled = S.corriendo;
    $("iqc-2").disabled = S.corriendo;
    $("iqc-2").textContent = S.plantilla ? "2 · Aprendido ✓" : S.aprendiendo ? "2 · Esperando…" : "2 · Aprender (si falla)";
    $("iqc-3").disabled = S.corriendo || !total;
    $("iqc-3").textContent = quitados && pendientes().length ? "3 · Continuar" : "3 · Quitar seleccionados";
    $("iqc-stop").disabled = !S.corriendo;
    $("iqc-reset").disabled = S.corriendo;
    const modo = S.plantilla ? "petición aprendida" : S.modoDirecto === "falló" ? "directo falló → usa 2" : "directo";
    $("iqc-resumen").textContent = total ? `En la lista: ${total} · quitados: ${quitados} · pendientes: ${total - quitados} · modo: ${modo}` : "";
    const ul = $("iqc-lista");
    ul.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const it of S.items.values()) {
      const li = document.createElement("li");
      li.innerHTML = `<input type="checkbox" ${it.sel ? "checked" : ""} ${it.estado === "quitado" ? "disabled" : ""}>
        <img src="${it.thumb}" referrerpolicy="no-referrer" loading="lazy"><a href="${it.href}" target="_blank">${it.shortcode}</a>
        <span class="st ${it.estado}">${it.estado}</span>`;
      li.querySelector("input").onchange = e => { it.sel = e.target.checked; guardar(); };
      frag.appendChild(li);
    }
    ul.appendChild(frag);
  }

  $("iqc-1").onclick = escanear;
  $("iqc-2").onclick = aprender;
  $("iqc-3").onclick = quitarSeleccionados;
  $("iqc-all").onclick = () => { S.items.forEach(i => (i.sel = true)); guardar(); render(); };
  $("iqc-none").onclick = () => { S.items.forEach(i => (i.sel = false)); guardar(); render(); };
  $("iqc-stop").onclick = () => { S.detener = true; };
  $("iqc-copy").onclick = copiarPeticion;
  $("iqc-reset").onclick = borrarGuardado;
  $("iqc-x").onclick = () => { raiz.remove(); };

  // ── Inicio: restaurar lo guardado ──────────────────────────────────────────
  cargarGuardado();
  if (S.items.size) {
    log(`Restauré tu progreso: ${pendientes().length} pendiente(s) de ${S.items.size}. Presiona "3 · Continuar" (o "1 · Escanear" para buscar nuevos).`);
  } else {
    log('Abre tu pestaña de compartidos y presiona "1 · Escanear".');
  }
  obtenerTokens().then(t => { if (!S.plantilla && !(t.fbDtsg && t.lsd && t.actor)) { S.modoDirecto = "falló"; render(); } });
  render();
})();
