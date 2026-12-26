# Visor Patrimonial 4.1

App web que lee tu Excel de cuentas y muestra patrimonio, cartera, gastos, rentabilidad y proyección. No tiene servidor: el Excel se lee en el navegador y los datos se guardan solo en ese dispositivo.

## Archivos

| Archivo | Qué hace |
|---|---|
| `index.html`, `styles.css` | Página y aspecto |
| `app.js` | Pantallas, gráficos y ajustes |
| `parser.js` | Lectura del Excel |
| `calc.js` | Cálculos: rentabilidad, reparto, simulación, revisión |
| `lock.js` | Código, Face ID y cifrado de lo guardado |
| `sw.js`, `manifest.webmanifest`, `icons/` | Icono en el móvil y uso sin conexión |
| `chart.umd.min.js`, `xlsx.full.min.js`, `figtree.woff2` | Librerías y tipo de letra, incluidas para no depender de internet |

## Qué espera del Excel

- Una hoja por año, con nombre `2019`, `2020`…, y una cabecera con los meses de `Ene` a `Dic`.
- Los bloques `Resumen`, `Ingresos`, `Gastos` y `Patrimonio`, en ese orden. Ingresos y Gastos acaban en `Total`; Patrimonio, en `Total invertido`.
- Cada fila entre `Patrimonio` y `Total invertido` es un activo. Si añades uno, aparece solo. Su tipo se deduce del nombre: `(RV)`, `(RF)`, `Oro`, `Cuentas`… Si no se reconoce, la app avisa y se elige en Ajustes.
- Debajo pueden ir las notas de cada mes, el detalle por banco y el bloque `Presupuesto`.
- Un mes cuenta como cerrado cuando ya ha terminado y tiene anotada `Rentab inv`.

## Cálculos

- **Rentabilidad**: cada mes, `Rentab inv` entre lo invertido al empezar más la mitad del dinero que entró o salió. Los meses se encadenan, así que aportar o retirar no la altera.
- **TIR**: tiene en cuenta cuándo entró cada euro.
- **Caídas**: sobre la rentabilidad encadenada, no sobre el saldo.
- **Proyección**: 2.000 simulaciones en euros de hoy. Solo varía lo invertido; los vehículos no entran.

## Bloqueo

- Se activa en Ajustes. Con él, datos y ajustes se guardan cifrados (AES-GCM) en el dispositivo.
- La clave de cifrado se abre con el código o con Face ID / Touch ID (WebAuthn con la extensión PRF, iOS 18 o posterior). Face ID está ligado al dominio: si cambia la dirección de la app, hay que activarlo de nuevo.
- Un código de 4 números frena a quien coja el móvil desbloqueado. No resistiría a un experto con una copia de los datos.
- Si se olvida, se borra lo guardado y se vuelve a cargar el Excel.
