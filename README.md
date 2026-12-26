# Visor Patrimonial 4.3.1

App web que lee tu Excel de cuentas y, si quieres, tu archivo de Portfolio Performance. Muestra patrimonio, cartera, gastos, rentabilidad y proyección. No tiene servidor: los archivos se leen en el navegador y los datos se guardan solo en ese dispositivo.

## Archivos

| Archivo | Qué hace |
|---|---|
| `index.html`, `styles.css` | Página y aspecto |
| `app.js` | Pantallas, gráficos y ajustes |
| `parser.js` | Lectura del Excel |
| `calc.js` | Cálculos: rentabilidad, reparto, simulación, revisión |
| `pp.js` | Lectura de Portfolio Performance y cálculo de posiciones |
| `analisis.js` | Cálculos de la vista Análisis |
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

## Portfolio Performance

- Admite `.xml` (normal y con id) y `.portfolio` (binario, XML comprimido y con contraseña). La contraseña no se guarda.
- Coste FIFO por cartera con comisiones e impuestos de compra, resultado total y TIR, con las mismas reglas que el programa. Comprobado con sus pruebas oficiales.
- De los precios solo se guarda el de cada fin de mes y el último.
- Los cambios de divisa son los del BCE, a través de `api.frankfurter.dev`. Es la única conexión que hace la app, y solo envía divisas y fechas. Sin conexión se usan los cambios anotados en las operaciones.
- Los valores sin operaciones y con historial de precios, como un índice, sirven para comparar en Rentabilidad.

## Análisis

Trabaja con el valor de cada fin de mes y el de hoy, en euros.

- **Frente al índice**: mete en el índice el mismo dinero en las mismas fechas y compara lo que valdría hoy.
- **Rentabilidad por cartera**: encadena los meses con el método de Dietz. Si faltan precios antiguos, usa los de tus operaciones y lo avisa.
- **Riesgo**: 36 meses de rentabilidades con los pesos de hoy. La parte de cada posición es su covarianza con la cartera por su peso.
- **Crisis**: aplica a la cartera de hoy lo que hizo cada valor en esas fechas. Si un valor no tenía precio, toma la media de su cartera.
- **Plan**: 2.000 simulaciones a 10 años. La rentabilidad la pone el usuario y la volatilidad sale de sus posiciones.
- Los avisos comparan datos con los límites del usuario. No son recomendaciones de inversión.

## Bloqueo

- Se activa en Ajustes. Con él, datos y ajustes se guardan cifrados (AES-GCM) en el dispositivo.
- La clave de cifrado se abre con el código o con Face ID / Touch ID (WebAuthn con la extensión PRF, iOS 18 o posterior). Face ID está ligado al dominio: si cambia la dirección de la app, hay que activarlo de nuevo.
- Un código de 4 números frena a quien coja el móvil desbloqueado. No resistiría a un experto con una copia de los datos.
- Si se olvida, se borra lo guardado y se vuelve a cargar el Excel.
