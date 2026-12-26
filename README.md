# Mis Gastos

App web instalable (PWA) para controlar los gastos del mes y armar un presupuesto mensual en pesos chilenos.

- Sube la cartola de BancoEstado (Excel, CSV o PDF, crédito o débito) y la app clasifica cada gasto por categoría.
- Clasifica con reglas por comercio y aprende de tus correcciones. Opcional: agrega una clave gratuita de Google Gemini (o una de Claude) para clasificar con IA.
- Presupuesto por categoría, saldo disponible, gasto por día y resumen por medio de pago.
- Los datos se guardan solo en tu teléfono (localStorage). Usa «Descargar respaldo» para guardar una copia.
- Pestaña Patrimonio: depósitos a plazo (interés y aviso de vencimiento), otras inversiones y deudas con cuotas; las cuotas se descuentan en el presupuesto.
- Avisos por correo: un Google Apps Script (gmail/Code.gs) en tu cuenta lee los avisos de compra de BancoEstado y la app los agrega sola al abrirse. Lo que cargas a Copec Pay cuenta como bencina y lo que devuelves de Copec Pay a tu cuenta se resta.
- Resumen del mes que terminó (los primeros 10 días), ajustes de presupuesto sugeridos según tus últimos 3 meses, «Cubrir» un exceso con lo que sobra en otra categoría y búsqueda de un comercio en los últimos 12 meses.
- Gráfica de ahorro por mes en la pestaña Ahorro: ingreso menos lo gastado en cada uno de los últimos 12 meses, con el ingreso corregible mes a mes. Debajo, una tabla con ingreso, gastos, ahorro y lo que quedó al cierre de cada mes.
- De dónde viene tu plata (Ahorro): cada ingreso con quién lo mandó y su tipo (sueldo, intereses, bono, personas, otro; el préstamo no cuenta y la devolución se resta de los gastos). Se anotan al subir la cartola de la cuenta y la app recuerda el tipo por emisor.
- Me devolvieron una parte (al abrir un gasto): resta lo que otra persona te devolvió y esa transferencia deja de sumar como ingreso.
- «Esta semana»: cuánto te queda para compras del día a día en la semana; curva del mes contra el mes pasado con proyección; calendario de días sin gastos; gastos hormiga (compras de hasta $5.000); recordatorio de respaldo y envío del respaldo a Drive/WhatsApp; atajos al mantener presionado el ícono (Anotar gasto, Subir cartola, Presupuesto).
- La publicidad del banco no se anota como gasto, y un gasto editado o cambiado de mes no se repite al releer el correo. «Cargar respaldo» acepta también un archivo de corrección, que quita, cambia y agrega movimientos puntuales sin tocar lo demás y se puede deshacer.
- Los meses anteriores a diciembre de 2026, cuando todavía no se manejaba presupuesto, usan como presupuesto lo que se gastó en cada categoría.
- Plata en tu cuenta (pestaña Mes): anotas el saldo del banco y la app muestra cuánto deberías tener según lo gastado después, y cuánto te queda hasta el próximo sueldo (último día hábil del mes) con los pagos pendientes descontados, sin mirar el presupuesto.
- Cinco pestañas, una pregunta cada una: Mes (cuánto puedo gastar), Análisis (en qué se me va), Ahorro (cuánto ahorro y de dónde viene mi plata), Presupuesto y Patrimonio. Ajustes está en el engranaje de arriba. Lo secundario queda plegado en una línea con su cifra, y la app recuerda qué dejaste abierto.
- Pagos fijos vencidos (pestaña Mes): si un pago fijo ya venció y no está anotado, sigue en la lista como «Venció el…» con «Ya se pagó» (lo anota con el día en que se cobró) y «Este mes no».
- Funciona sin conexión una vez instalada.

## Instalar en el celular
- **Android (Chrome):** abre la página, menú ⋮ → «Instalar app» o «Agregar a pantalla principal».
- **iPhone (Safari):** abre la página, botón Compartir → «Agregar a inicio».
