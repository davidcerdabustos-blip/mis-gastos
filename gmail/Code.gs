var BANCO = 'BancoEstado'; // o 'Banco de Chile'
var VERSION_SCRIPT = 9; // la app muestra este número junto a «Copiar código del script»
var BUSQUEDA = BANCO === 'Banco de Chile'
  ? 'from:bancochile.cl {subject:compra subject:cargo subject:transferencia subject:giro subject:pago subject:traspaso subject:uso} newer_than:400d'
  : '{from:bancoestado subject:BancoEstado} {subject:compra subject:cargo subject:transferencia subject:giro subject:pago subject:traspaso subject:dinero} newer_than:400d';
var BUSQUEDA_DAP = 'from:bancoestado "Plazo" {"Depósito a Plazo" "Deposito a Plazo"} newer_than:400d';
// Plata que devuelves desde Copec Pay a tu cuenta del banco: la app la resta de lo que cargaste. No se leen las compras hechas con Copec Pay, porque la carga ya cuenta como gasto.
var BUSQUEDA_COPEC = 'from:copecpay.cl subject:retiro newer_than:400d';

var RESPALDO = 'Mis Gastos - respaldo.json';

// Clave secreta: la app la pone sola al tocar «Copiar código del script». Con clave, quien tenga solo el enlace /exec no puede ver tus gastos ni tu respaldo.
// Si la dejas vacía ('') el script funciona igual que antes, sin protección.
var CLAVE = '';

function claveOk_(k) {
  if (!CLAVE) return true;
  k = String(k || '');
  if (k.length !== CLAVE.length) return false;
  var dif = 0;
  for (var i = 0; i < k.length; i++) dif |= k.charCodeAt(i) ^ CLAVE.charCodeAt(i);
  return dif === 0;
}

function sinClave_() {
  return json_({ ok: false, error: 'clave', v: VERSION_SCRIPT });
}

function configurar() {
  DriveApp.getRootFolder(); // pide el permiso de Google Drive para guardar el respaldo diario de la app
  Logger.log('Permisos listos. Ahora copia el enlace de la Aplicación web (termina en /exec) y pégalo en la app.');
  probar();
}

function probar() {
  var items = leer_(Date.now() - 7 * 86400000);
  Logger.log(items.length + ' avisos encontrados en los últimos 7 días (compras, traspasos y depósitos a plazo).');
  items.slice(0, 5).forEach(function (x) { Logger.log(JSON.stringify(x)); });
}

// La app habla con el script por POST, con la clave dentro del mensaje (así la clave no queda en ningún enlace).
// accion 'leer': avisos del correo · accion 'respaldo': traer el respaldo · sin accion: guardar el respaldo diario en tu Google Drive.
function doPost(e) {
  try {
    var body = e.postData.contents, d = JSON.parse(body);
    if (!d || !claveOk_(d.k)) return sinClave_();
    if (d.accion === 'leer') return json_({ ok: true, v: VERSION_SCRIPT, clave: !!CLAVE, items: leer_(Number(d.since || 0)) });
    if (d.accion === 'respaldo') return respaldo_();
    if (d.app !== 'mis-gastos') return json_({ ok: false, error: 'no es un respaldo' });
    delete d.k;
    body = JSON.stringify(d);
    var it = DriveApp.getFilesByName(RESPALDO);
    if (it.hasNext()) { var f = it.next(); guardar_('Mis Gastos - respaldo anterior.json', f.getBlob().getDataAsString()); f.setContent(body); }
    else DriveApp.createFile(RESPALDO, body, 'application/json');
    return json_({ ok: true });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}

function respaldo_() {
  var it = DriveApp.getFilesByName(RESPALDO);
  if (!it.hasNext()) return json_({ ok: true, backup: null });
  var f = it.next();
  return json_({ ok: true, saved: f.getLastUpdated().toISOString(), backup: JSON.parse(f.getBlob().getDataAsString()) });
}

function guardar_(name, content) {
  var it = DriveApp.getFilesByName(name);
  if (it.hasNext()) it.next().setContent(content); else DriveApp.createFile(name, content, 'application/json');
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!claveOk_(p.k)) return sinClave_(); // con clave puesta, abrir el enlace solo no muestra nada
  if (p.respaldo) return respaldo_();
  return json_({ ok: true, v: VERSION_SCRIPT, clave: !!CLAVE, items: leer_(Number(p.since || 0)) });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function leer_(since) {
  var q = BUSQUEDA;
  var desde = since ? ' after:' + Utilities.formatDate(new Date(since - 2 * 86400000), 'GMT', 'yyyy/MM/dd') : '';
  q += desde;
  var out = [], ids = {};
  var threads = [];
  for (var start = 0; start < 1000; start += 100) {
    var page = GmailApp.search(q, start, 100);
    threads = threads.concat(page);
    if (page.length < 100) break;
  }
  threads.forEach(function (t) {
    t.getMessages().forEach(function (m) {
      if (since && m.getDate().getTime() < since - 2 * 86400000) return;
      var it = parsear_(m);
      if (it) { ids[it.id] = 1; out.push(it); }
    });
  });
  GmailApp.search(BUSQUEDA_COPEC + desde, 0, 100).forEach(function (t) {
    t.getMessages().forEach(function (m) {
      if (since && m.getDate().getTime() < since - 2 * 86400000) return;
      var it = retiroCopec_(m);
      if (it && !ids[it.id]) { ids[it.id] = 1; out.push(it); }
    });
  });
  var props = PropertiesService.getScriptProperties(), cards = {};
  try { cards = JSON.parse(props.getProperty('CARDS') || '{}'); } catch (e) {}
  out.forEach(function (x) { if (x.card && x.pay) cards[x.card] = x.pay; });
  out.forEach(function (x) { if (x.card && !x.pay && cards[x.card]) x.pay = cards[x.card]; });
  props.setProperty('CARDS', JSON.stringify(cards));
  // Los depósitos a plazo se leen como máximo una vez cada 12 horas, para no gastar el límite diario de Gmail.
  var daps = null, cached = props.getProperty('DAPS'), at = Number(props.getProperty('DAPS_AT') || 0);
  if (since && cached && Date.now() - at < 12 * 3600000) { try { daps = JSON.parse(cached); } catch (e) {} }
  if (!daps) {
    daps = [];
    GmailApp.search(BUSQUEDA_DAP, 0, 50).forEach(function (t) {
      t.getMessages().forEach(function (m) {
        var it = dap_(m);
        if (it) daps.push(it);
      });
    });
    try { props.setProperty('DAPS', JSON.stringify(daps)); props.setProperty('DAPS_AT', String(Date.now())); } catch (e) {}
  }
  daps.forEach(function (it) { if (!ids[it.id]) out.push(it); });
  return out;
}

function ignorado_(m, motivo) {
  return { kind: 'ignorado', motivo: motivo, id: m.getId(), date: Utilities.formatDate(m.getDate(), 'America/Santiago', 'yyyy-MM-dd'), subject: (m.getSubject() || '').slice(0, 120) };
}

function parsear_(m) {
  var subj = m.getSubject() || '';
  var body = (m.getPlainBody() || '').replace(/\s+/g, ' ').trim();
  var txt = subj + ' | ' + body;
  if (/dep[oó]sito a plazo/i.test(txt)) return dap_(m);
  // plata que te mandaron: no es gasto (el aviso también dice «Monto transferido», igual que el de las que haces tú)
  if (/has recibido (?:una |un )?(?:transferencia|abono|dep[oó]sito)/i.test(body)) return ignorado_(m, 'abono recibido');
  var giro = /\bgiro\b/i.test(subj) || /se ha realizado un giro/i.test(body);
  var kind = 'gasto';
  var dest = (body.match(/Destino\s*:?\s*Producto\s*:?\s*([A-Za-zÁÉÍÓÚáéíóúñÑ ]{3,40}?)\s*(?:N[°º]|Nro|Numero|Número|Comentario|$)/i) || [])[1] || '';
  if (/rechazad|no (?:se )?pudo (?:ser )?realizar|anulad|revers/i.test(subj + ' ' + body.slice(0, 400))) kind = 'rechazo';
  else if (/entre mis cuentas|traspaso/i.test(subj + ' ' + body.slice(0, 300))) kind = 'traspaso';
  else if (/tarjeta|cr[eé]dito/i.test(dest) || /pago (?:de )?(?:tu |su )?tarjeta/i.test(txt)) kind = 'pagotc';
  else if (/cuenta ?rut|cuenta ?pro|cuenta vista|cuenta corriente|ahorro|chequera/i.test(dest) && !/destinatario|nombre\s*:/i.test(body)) kind = 'traspaso';
  // abonos que recibes no son gasto (pero una transferencia que haces tú, con «Hacia» o «Acabas de realizar», sí)
  if (kind === 'gasto' && /abono|dep[oó]sito|transferencia recibida|te transfiri|recibiste/i.test(txt) && !/compra|cargo|pago/i.test(txt) && !/Hacia\s*:?\s*Nombre|acabas de realizar|monto transferido|transferencia que realizaste/i.test(body)) return ignorado_(m, 'parece un abono recibido');
  var NUM = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:,\\d{1,2})?)';
  var mm = txt.match(new RegExp('monto transferido\\s*:?\\s*(\\$)?\\s?' + NUM, 'i')) ||
           txt.match(new RegExp('(?:\\bpor|monto(?: total)?:?)\\s*(USD|US\\$|U\\$S|\\$|CLP)?\\s?' + NUM, 'i')) ||
           txt.match(new RegExp('(USD|US\\$|U\\$S|\\$)\\s?' + NUM, 'i'));
  if (!mm) return ignorado_(m, 'no encontré el monto');
  var value = parseFloat(mm[2].replace(/\./g, '').replace(',', '.'));
  if (!value) return ignorado_(m, 'monto en cero');
  var currency = /U/i.test(mm[1] || '') ? 'USD' : 'CLP';
  var amount = currency === 'USD' ? Math.round(value * dolar_()) : Math.round(value);
  var merchant = '';
  var holder = ((body.match(/Estimado\(?a?\)?\s*:?\s*([A-ZÁÉÍÓÚÑ ]{5,60}?)(?=\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]|\s*[,:]|$)/) || body.match(/^\s*(?:Hola\s+)?([A-ZÁÉÍÓÚÑ]{2,}(?: [A-ZÁÉÍÓÚÑ]{2,}){1,5})\b/) || [])[1] || '').trim();
  var hacia = body.match(/Hacia\s*:?\s*Nombre\s*:?\s*(.+?)\s+RUT\b/i) ||
              body.match(/transferencia que realizaste.{0,60}?\d\s*Para\s*:?\s*(.+?)\s*RUT/i); // «Aviso de Transferencia de Fondos»
  if (hacia) {
    var to = hacia[1].trim();
    var hw = holder.toUpperCase().split(/\s+/).filter(function (w) { return w.length > 2; });
    var tw = to.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (hw.length >= 2 && hw.slice(0, 2).every(function (w) { return tw.indexOf(w.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) >= 0; })) kind = 'traspaso';
    merchant = 'Transferencia a ' + to.toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); });
    // Plata que mandas a tu cuenta Copec Pay es para bencina: se cuenta como gasto de transporte, no como traspaso.
    var banco = (body.match(/Hacia\s*:?.*?Banco\s*:?\s*([A-Za-zÁÉÍÓÚáéíóúñÑ ]{3,30}?)\s+(?:N[°º]|Producto|E-?mail|Comentario|$)/i) || [])[1] || '';
    var coment = (body.match(/Comentario\s*:?\s*([^|]{1,40}?)(?:\s{2,}|$|\s+(?:Operaci|600 ?200|bancoestado))/i) || [])[1] || '';
    if (/copec/i.test(banco) || /Banco\s*:?\s*Copec|Copec\s*Pay/i.test(body.slice(hacia.index))) { kind = 'gasto'; merchant = 'Copec Pay' + (coment ? ' (' + coment.trim() + ')' : ' (bencina)'); }
  }
  var me = !merchant && txt.match(/\ben\s+(.{3,80}?)\s+asociad[oa]/i);
  if (me) merchant = me[1].replace(/\s+por\s+(?:USD|US\$|CLP|\$)\s?[\d.,]+$/i, '').replace(/\s+\S*\.(?:com|co|cl|net|io)\S*/ig, '').replace(/\s+(?:CL|CHL|US|USA)$/i, '').trim().slice(0, 40);
  if (giro) merchant = 'Giro ' + (!merchant || /redbanc/i.test(merchant) ? 'Redbanc' : 'en ' + merchant) + ' (retiro de efectivo)';
  // «Comprobante de Pago de Servicios»: luz, agua, etc.
  var sv = !merchant && /pago de servicios/i.test(subj) && body.match(/\bServicio(?!s)\s*:?\s*([^$|]{2,40}?)\s*\$/);
  if (sv) merchant = sv[1].trim();
  var mc = !merchant && txt.match(/(?:comercio|establecimiento)\s*:?\s*([^.,;|]{3,40})/i);
  if (mc) merchant = mc[1].replace(/\s+(?:el|con|por|fecha|monto|a las|hora|asociad\w*)\b.*$/i, '').trim();
  if (!merchant) {
    var re = /\ben\s+([A-ZÁÉÍÓÚÑ0-9][A-ZÁÉÍÓÚÑ0-9*&'.\- ]{2,39})(?=\s+(?:el|con|por|a las|hora|asociad\w*)\b|[.,;|]|$)/g, r;
    while ((r = re.exec(txt))) { if (/[A-ZÁÉÍÓÚÑ]{2}/.test(r[1])) { merchant = r[1].trim(); break; } }
  }
  var tj = txt.match(/tarjeta de (cr[eé]dito|d[eé]bito)/i);
  var card = (txt.match(/terminada en\s*\**\s*(\d{4})/i) || [])[1] || '';
  var pay = tj ? (/cr/i.test(tj[1]) ? 'credito' : 'debito') : hacia || /Desde\s*:?\s*Producto|con cargo a (?:su |tu )?cuenta|cuenta corriente/i.test(body) ? 'debito' : /cr[eé]dito/i.test(txt) ? 'credito' : (/d[eé]bito|cuentarut|cuenta rut|redcompra|vista|chequera/i.test(txt) ? 'debito' : '');
  var d = m.getDate();
  // «Fecha y hora» manda: el comprobante de servicios trae antes la fecha de vencimiento de la cuenta
  var dm = body.match(/Fecha y hora(?: de TEF)?\s*:?\s*(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/i) || body.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/);
  if (dm) {
    var y = Number(dm[3]); if (y < 100) y += 2000;
    var cand = new Date(y, Number(dm[2]) - 1, Number(dm[1]), 12);
    if (!isNaN(cand) && Math.abs(cand - d) < 10 * 86400000) d = cand;
  }
  return {
    kind: kind,
    dest: dest.trim(),
    id: m.getId(),
    date: Utilities.formatDate(d, 'America/Santiago', 'yyyy-MM-dd'),
    amount: amount,
    currency: currency,
    original: value,
    merchant: merchant,
    pay: pay,
    card: card,
    subject: subj.slice(0, 120)
  };
}

// «Tu retiro se realizó con éxito» de Copec Pay. El texto plano del correo no trae el monto: hay que leer el HTML.
function retiroCopec_(m) {
  var subj = m.getSubject() || '';
  if (!/retiro/i.test(subj)) return null;
  var body = (m.getBody() || '').replace(/<!--[\s\S]*?-->|<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  if (!/retiro se realiz[oó] con [eé]xito/i.test(subj + ' ' + body)) return null;
  var mm = body.match(/Monto\s*:?\s*\$\s*(\d{1,3}(?:\.\d{3})+|\d+)/i);
  var amount = mm ? Number(mm[1].replace(/\./g, '')) : 0;
  if (!amount) return ignorado_(m, 'retiro de Copec Pay sin monto');
  var f = body.match(/Fecha y hora\s*:?\s*(\d{4}-\d{2}-\d{2})/i);
  return {
    kind: 'retirocopec',
    id: m.getId(),
    date: f ? f[1] : Utilities.formatDate(m.getDate(), 'America/Santiago', 'yyyy-MM-dd'),
    amount: amount,
    merchant: 'Devuelto desde Copec Pay',
    pay: 'debito',
    subject: subj.slice(0, 120)
  };
}

function dap_(m) {
  var body = (m.getSubject() || '') + ' | ' + (m.getPlainBody() || '').replace(/\s+/g, ' ');
  if (!/realizaste|contrataci|renova|renov[oó]|exitosamente/i.test(body)) return null;
  var num = function (re) { var r = body.match(re); return r ? Number(r[1].replace(/\./g, '').replace(',', '.')) : 0; };
  var fecha = function (re) { var r = body.match(re); return r ? r[3] + '-' + ('0' + r[2]).slice(-2) + '-' + ('0' + r[1]).slice(-2) : ''; };
  var amount = num(/Plazo por \$\s?([\d.]+)/i) || num(/monto (?:inicial|invertido|depositado)\s*:?\s*\$\s?([\d.]+)/i);
  var start = fecha(/Fecha de dep[oó]sito\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i) || fecha(/con fecha (\d{1,2})\/(\d{1,2})\/(\d{4})/i);
  var end = fecha(/vencimiento\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
  if (!amount || !start || !end) return null;
  return {
    kind: 'dap',
    id: m.getId(),
    date: start,
    start: start,
    end: end,
    amount: amount,
    final: num(/Monto final\s*:?\s*\$\s?([\d.]+)/i),
    rate: num(/Tasa de inter[eé]s del per[ií]odo\s*:?\s*([\d.,]+)\s*%/i) || num(/Tasa[^:]{0,30}:\s*([\d,]+)\s*%/i),
    days: num(/Plazo\s*:\s*(\d+)\s*d[ií]as/i),
    renovable: /renovable/i.test(body),
    account: ((body.match(/Cuenta de cargo\s*:?\s*([^.|]{3,40})/i) || [])[1] || '').trim()
  };
}

function dolar_() {
  var c = CacheService.getScriptCache(), v = c.get('USD');
  if (v) return Number(v);
  try {
    var d = JSON.parse(UrlFetchApp.fetch('https://mindicador.cl/api/dolar', { muteHttpExceptions: true }).getContentText());
    var val = d && d.serie && d.serie[0] && d.serie[0].valor;
    if (val) { c.put('USD', String(val), 21600); return val; }
  } catch (e) {}
  return 950;
}
