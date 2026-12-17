/*
 * Instagram – Quitar compartidos (reposts) en masa
 * Basado en la idea de davidarroyo1234/InstagramUnfollowers (script de consola).
 *
 * USO:
 *   1. Entra a https://www.instagram.com/TU_USUARIO/reposts/ con tu sesión iniciada.
 *   2. Abre la consola (Ctrl+Shift+J en Windows / Cmd+Opt+J en Mac), pega todo y Enter.
 *   3. Paso 1: "Escanear" -> baja solo por la pestaña y junta tus compartidos.
 *   4. Paso 2: "Aprender" -> abre UNO de tus compartidos y quítalo a mano (botón de compartir/repost).
 *              El script copia la petición que manda Instagram.
 *   5. Paso 3: marca los que quieras y "Quitar seleccionados".
 *
 * Úsalo bajo tu propio riesgo: no está afiliado a Instagram y automatizar acciones
 * puede causar bloqueos temporales. Respeta las pausas.
 */
(() => {
  "use strict";

  if (window.__iqcLoaded) { alert("El script ya está cargado. Recarga la página para reiniciarlo."); return; }
  if (location.hostname !== "www.instagram.com") { alert("Ejecútalo en www.instagram.com"); return; }
  window.__iqcLoaded = true;

  // ── Configuración (igual que los "timings" del repo original) ──────────────
  const CFG = {
    delayEntre: 5000,      // ms entre cada compartido quitado (+ aleatorio 0–40%)
    pausaCada: 10,         // cada N quitados...
    pausaLarga: 120000,    // ...espera esto (ms)
    scrollSinCambios: 6,   // rondas de scroll sin nuevos posts para terminar el escaneo
    // Headers del cliente web (mismos valores que usa InstagramUnfollowers, dic 2026)
    appId: "936619743392459",
    asbdId: "359341",
  };

  // ── Utilidades ─────────────────────────────────────────────────────────────
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const getCookie = n => { const p = `; ${document.cookie}`.split(`; ${n}=`); return p.length === 2 ? p.pop().split(";").shift() : null; };
  const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const shortcodeAPk = sc => { let n = 0n; for (const c of sc) n = n * 64n + BigInt(ALFABETO.indexOf(c)); return n.toString(); };
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const headersApi = (extra = {}) => ({
    "X-IG-App-ID": CFG.appId,
    "X-ASBD-ID": CFG.asbdId,
    "X-IG-WWW-Claim": sessionStorage.getItem("www-claim-v2") || "0",
    "X-Requested-With": "XMLHttpRequest",
    "X-CSRFToken": getCookie("csrftoken") || "",
    ...extra,
  });
  const parseJsonSeguro = txt => { try { return JSON.parse(txt.replace(/^for \(;;\);/, "")); } catch { return null; } };

  const viewerId = getCookie("ds_user_id");
  if (!viewerId || !getCookie("csrftoken")) { alert("No encontré tu sesión (ds_user_id / csrftoken). Inicia sesión y recarga."); return; }

  // ── Estado ─────────────────────────────────────────────────────────────────
  const S = {
    items: new Map(),       // shortcode -> {shortcode, pk, href, thumb, estado}
    aprendiendo: false,
    capturas: [],           // POSTs capturados en modo aprendizaje
    plantilla: null,        // {url, method, headers, body, pk, shortcode, ownerPattern}
    corriendo: false,
    detener: false,
  };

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

  const NOMBRE_QUITAR = /DeleteMediaRepost/i; // usePolarisDeleteMediaRepostByMediaIDMutation (dic 2026)
  const nombreDe = c => {
    const m = /(?:^|&)fb_api_req_friendly_name=([^&]+)/.exec(c.body);
    return m ? decodeURIComponent(m[1]) : (c.headers["x-fb-friendly-name"] || new URL(c.url).pathname);
  };
  const variablesDe = body => { try { return JSON.parse(new URLSearchParams(body).get("variables")); } catch { return null; } };

  function revisarCapturas() {
    S.vistas = S.capturas.map(nombreDe);
    const c = [...S.capturas].reverse().find(x => NOMBRE_QUITAR.test(nombreDe(x)));
    if (!c) {
      if (S.vistas.some(n => /CreateMediaRepost/i.test(n))) log('Vi que lo COMPARTISTE. Presiona el botón otra vez para QUITARLO.');
      return;
    }
    const vars = variablesDe(c.body);
    const mediaId = vars && vars.input && vars.input.media_id;
    if (!mediaId) { log("Capturé la acción pero no encontré el media_id. Presiona \"Copiar petición\" y mándamela."); return; }
    S.plantilla = {
      url: c.url, method: c.method, body: c.body, vars,
      headers: Object.fromEntries(Object.entries(c.headers).filter(([k]) => !/^(cookie|content-length)$/i.test(k))),
      pk: String(mediaId), nombre: nombreDe(c),
    };
    S.aprendiendo = false;
    const it = [...S.items.values()].find(i => i.pk === String(mediaId));
    if (it) it.estado = "quitado";
    window.__iqcPlantilla = S.plantilla;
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
    log("Escaneando… (no cambies de pestaña)");
    let sinCambios = 0, antes = -1;
    while (sinCambios < CFG.scrollSinCambios) {
      document.querySelectorAll('main a[href*="/p/"], main a[href*="/reel/"]').forEach(a => {
        const m = /\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/.exec(a.getAttribute("href"));
        if (!m || S.items.has(m[1])) return;
        const img = a.querySelector("img");
        S.items.set(m[1], { shortcode: m[1], pk: shortcodeAPk(m[1]), href: a.href, thumb: img ? img.src : "", estado: "pendiente", sel: true });
      });
      if (S.items.size === antes) sinCambios++; else { sinCambios = 0; antes = S.items.size; render(); }
      window.scrollTo(0, document.body.scrollHeight);
      await sleep(1200 + Math.random() * 800);
    }
    window.scrollTo(0, 0);
    log(`Encontré ${S.items.size} compartido(s).`);
    render();
  }

  // ── Paso 2: modo aprendizaje ───────────────────────────────────────────────
  // Copia la petición aprendida sin tokens de sesión, para revisarla.
  async function copiarPeticion() {
    const base = S.plantilla || (S.capturas.length ? { ...S.capturas[S.capturas.length - 1], nota: "sin aprender; última petición vista" } : null);
    if (!base) { alert("Todavía no se ha capturado nada (haz el paso 2)."); return; }
    const P = JSON.parse(JSON.stringify(base));
    P.accionesVistas = S.vistas || [];
    P.todasLasPeticiones = S.capturas.map(c => /(?:^|&)fb_api_req_friendly_name=([^&]+)/.exec(c.body)?.[1] || c.url);
    P.body = P.body.replace(/((?:^|&)(?:fb_dtsg|lsd|jazoest|av|__user|__hs|__dyn|__csr|__hsi|__spin_t|__spin_r|__rev|__s)=)[^&]*/g, "$1XXX");
    for (const k of Object.keys(P.headers)) if (/csrf|claim|lsd|session/i.test(k)) P.headers[k] = "XXX";
    const txt = JSON.stringify(P, null, 2);
    try { await navigator.clipboard.writeText(txt); alert("Copiado. Pégalo en el chat."); }
    catch { console.log(txt); alert("No pude copiar solo; lo dejé en la consola. Cópialo de ahí."); }
  }

  function aprender() {
    S.capturas = [];
    S.aprendiendo = true;
    log("👀 Modo aprendizaje: abre UNO de tus compartidos (en esta misma pestaña) y quítalo con el botón de repost.");
    render();
  }

  // ── Paso 3: quitar en masa ─────────────────────────────────────────────────
  const ownerCache = {};
  async function ownerDe(pk) {
    if (ownerCache[pk]) return ownerCache[pk];
    const r = await fetchOriginal(`https://www.instagram.com/api/v1/media/${pk}/info/`, { headers: headersApi(), credentials: "include" });
    const j = parseJsonSeguro(await r.text());
    const id = j && j.items && j.items[0] && (j.items[0].user?.pk || j.items[0].user?.id);
    if (!id) throw new Error("no pude obtener el autor del post");
    return (ownerCache[pk] = String(id));
  }

  let contadorMutacion = 100;
  async function quitarUno(it) {
    const P = S.plantilla;
    const vars = JSON.parse(JSON.stringify(P.vars));
    vars.input.media_id = it.pk;
    if ("client_mutation_id" in vars.input) vars.input.client_mutation_id = String(++contadorMutacion);
    const params = new URLSearchParams(P.body);
    params.set("variables", JSON.stringify(vars));
    const r = await fetchOriginal(P.url, {
      method: "POST", credentials: "include", body: params.toString(),
      headers: { ...P.headers, "x-csrftoken": getCookie("csrftoken") || "" },
    });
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

  async function quitarSeleccionados() {
    if (!S.plantilla) { alert("Primero haz el paso 2 (aprender)."); return; }
    const lista = [...S.items.values()].filter(i => i.sel && i.estado !== "quitado");
    if (!lista.length) { alert("No hay compartidos seleccionados."); return; }
    if (!confirm(`¿Quitar ${lista.length} compartido(s)? Los posts originales no se borran, solo dejan de estar compartidos en tu perfil.`)) return;
    S.corriendo = true; S.detener = false; render();
    let hechos = 0;
    for (const it of lista) {
      if (S.detener) { log("⏹ Detenido."); break; }
      try { it.estado = await quitarUno(it); } catch (e) { console.warn(e); it.estado = "error"; }
      render();
      if (it.estado === "bloqueado") { log("⛔ Instagram limitó las acciones. Espera unas horas y vuelve a intentar."); break; }
      if (it.estado === "quitado") hechos++;
      log(`Quitados: ${hechos}/${lista.length}`);
      if (hechos && hechos % CFG.pausaCada === 0) { log(`Pausa de seguridad de ${CFG.pausaLarga / 1000}s…`); await sleep(CFG.pausaLarga); }
      else await sleep(CFG.delayEntre * (1 + Math.random() * 0.4));
    }
    S.corriendo = false; render();
    log(`Listo. Quitados: ${hechos}. Errores: ${[...S.items.values()].filter(i => i.estado === "error").length}.`);
  }

  // ── Interfaz ───────────────────────────────────────────────────────────────
  const raiz = document.createElement("div");
  raiz.id = "iqc";
  raiz.innerHTML = `
  <style>
    #iqc{position:fixed;top:12px;right:12px;width:380px;max-height:88vh;z-index:999999;background:#111;color:#eee;
      font:13px system-ui,sans-serif;border-radius:12px;box-shadow:0 8px 30px #0008;display:flex;flex-direction:column;overflow:hidden}
    #iqc header{padding:10px 12px;background:#222;display:flex;justify-content:space-between;align-items:center;font-weight:600}
    #iqc .bar{display:flex;gap:6px;flex-wrap:wrap;padding:10px 12px}
    #iqc button{background:#0095f6;color:#fff;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:12px}
    #iqc button:disabled{opacity:.4;cursor:default}
    #iqc button.sec{background:#333}
    #iqc #iqc-log{padding:0 12px 8px;color:#9cf;min-height:18px}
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
    <button id="iqc-2">2 · Aprender</button>
    <button id="iqc-3">3 · Quitar seleccionados</button>
    <button class="sec" id="iqc-all">Marcar todo</button>
    <button class="sec" id="iqc-none">Desmarcar</button>
    <button class="sec" id="iqc-stop">Detener</button>
    <button class="sec" id="iqc-copy">Copiar petición</button>
  </div>
  <div id="iqc-log">Abre tu pestaña de compartidos y presiona "Escanear".</div>
  <ul id="iqc-lista"></ul>`;
  document.body.appendChild(raiz);

  const $ = id => raiz.querySelector("#" + id);
  const log = m => { $("iqc-log").textContent = m; console.log("[IQC]", m); };

  function render() {
    $("iqc-1").disabled = S.corriendo;
    $("iqc-2").disabled = S.corriendo;
    $("iqc-2").textContent = S.plantilla ? "2 · Aprendido ✓" : S.aprendiendo ? "2 · Esperando…" : "2 · Aprender";
    $("iqc-3").disabled = S.corriendo || !S.plantilla;
    $("iqc-stop").disabled = !S.corriendo;
    const ul = $("iqc-lista");
    ul.innerHTML = "";
    for (const it of S.items.values()) {
      const li = document.createElement("li");
      li.innerHTML = `<input type="checkbox" ${it.sel ? "checked" : ""} ${it.estado === "quitado" ? "disabled" : ""}>
        <img src="${it.thumb}" referrerpolicy="no-referrer"><a href="${it.href}" target="_blank">${it.shortcode}</a>
        <span class="st ${it.estado}">${it.estado}</span>`;
      li.querySelector("input").onchange = e => (it.sel = e.target.checked);
      ul.appendChild(li);
    }
  }

  $("iqc-1").onclick = escanear;
  $("iqc-2").onclick = aprender;
  $("iqc-3").onclick = quitarSeleccionados;
  $("iqc-all").onclick = () => { S.items.forEach(i => (i.sel = true)); render(); };
  $("iqc-none").onclick = () => { S.items.forEach(i => (i.sel = false)); render(); };
  $("iqc-stop").onclick = () => { S.detener = true; };
  $("iqc-copy").onclick = copiarPeticion;
  $("iqc-x").onclick = () => { raiz.remove(); };
  render();
})();
