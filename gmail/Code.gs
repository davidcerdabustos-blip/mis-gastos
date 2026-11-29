/**
 * Mis Gastos: lector de avisos de compra de BancoEstado en tu Gmail.
 * Corre en TU cuenta de Google. Solo lee correos y entrega los datos
 * a tu app cuando ella los pide con tu código secreto.
 *
 * Pasos (una sola vez, mejor desde un computador):
 *  1. Implementar > Nueva implementación > Tipo: Aplicación web.
 *     Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario (Anyone). Implementar y autorizar.
 *  2. Arriba elige la función "configurar" y toca Ejecutar.
 *  3. Copia el enlace que aparece en el registro y pégalo en la app (Presupuesto > Avisos por correo).
 */

// Qué correos leer. Si tus avisos llegan desde otra dirección, cámbiala aquí.
var BUSQUEDA = 'from:(bancoestado.cl OR bancoestado) newer_than:60d';

function configurar() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', Utilities.getUuid().replace(/-/g, ''));
  var url = ScriptApp.getService().getUrl();
  if (!url) {
    Logger.log('Primero haz el paso 1: Implementar > Nueva implementación > Aplicación web.');
    return;
  }
  Logger.log('Copia este enlace completo y pégalo en la app:');
  Logger.log(url + '?t=' + p.getProperty('TOKEN'));
  probar();
}

function probar() {
  var items = leer_(0);
  Logger.log(items.length + ' avisos de compra encontrados en los últimos 60 días.');
  items.slice(0, 5).forEach(function (x) { Logger.log(JSON.stringify(x)); });
}

function doGet(e) {
  var tok = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!tok || !e || !e.parameter || e.parameter.t !== tok) return json_({ error: 'token' });
  var since = Number(e.parameter.since || 0);
  return json_({ ok: true, items: leer_(since) });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function leer_(since) {
  var q = BUSQUEDA;
  if (since) q += ' after:' + Utilities.formatDate(new Date(since - 2 * 86400000), 'GMT', 'yyyy/MM/dd');
  var out = [];
  GmailApp.search(q, 0, 100).forEach(function (t) {
    t.getMessages().forEach(function (m) {
      if (since && m.getDate().getTime() < since - 2 * 86400000) return;
      var it = parsear_(m);
      if (it) out.push(it);
    });
  });
  return out;
}

function parsear_(m) {
  var subj = m.getSubject() || '';
  var body = (m.getPlainBody() || '').replace(/\s+/g, ' ').trim();
  var txt = subj + ' | ' + body;
  // ignora abonos y transferencias recibidas
  if (/abono|dep[oó]sito|transferencia recibida|te transfiri|recibiste/i.test(txt) && !/compra|cargo|pago/i.test(txt)) return null;
  var mm = txt.match(/\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?/);
  if (!mm) return null;
  var amount = parseInt(mm[1].replace(/\./g, ''), 10);
  if (!amount) return null;
  var merchant = '';
  var mc = txt.match(/(?:comercio|establecimiento)\s*:?\s*([^.,;|]{3,40})/i);
  if (mc) merchant = mc[1].replace(/\s+(?:el|con|por|fecha|monto|a las|hora)\b.*$/i, '').trim();
  if (!merchant) {
    var re = /\ben\s+([A-ZÁÉÍÓÚÑ0-9][A-ZÁÉÍÓÚÑ0-9*&'.\- ]{2,39})(?=\s+(?:el|con|por|a las|hora)\b|[.,;|]|$)/g, r;
    while ((r = re.exec(txt))) { if (/[A-ZÁÉÍÓÚÑ]{2}/.test(r[1])) { merchant = r[1].trim(); break; } }
  }
  var pay = /cr[eé]dito/i.test(txt) ? 'credito' : (/d[eé]bito|cuentarut|cuenta rut|redcompra|vista|chequera/i.test(txt) ? 'debito' : '');
  var d = m.getDate();
  var dm = body.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/);
  if (dm) {
    var y = Number(dm[3]); if (y < 100) y += 2000;
    var cand = new Date(y, Number(dm[2]) - 1, Number(dm[1]), 12);
    if (!isNaN(cand) && Math.abs(cand - d) < 10 * 86400000) d = cand;
  }
  return {
    id: m.getId(),
    date: Utilities.formatDate(d, 'America/Santiago', 'yyyy-MM-dd'),
    amount: amount,
    merchant: merchant,
    pay: pay,
    subject: subj.slice(0, 120)
  };
}
