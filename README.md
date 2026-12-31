# Visor Patrimonial 5.13

App web que lee tu Excel de cuentas y, si quieres, tu archivo de Portfolio Performance. Muestra patrimonio, cartera, gastos, rentabilidad y proyección. No tiene servidor: los archivos se leen en el navegador y los datos se guardan solo en ese dispositivo.

## Archivos

| Archivo | Qué hace |
|---|---|
| `index.html`, `styles.css` | Página y aspecto |
| `app.js` | Pantallas, gráficos y ajustes |
| `parser.js` | Lectura del Excel |
| `calc.js` | Cálculos: rentabilidad, reparto, simulación, revisión |
| `pp.js` | Lectura de Portfolio Performance y cálculo de posiciones |
| `analisis.js` | Rentabilidad de cada cartera de Portfolio Performance |
| `lock.js` | Código, Face ID y cifrado de lo guardado |
| `sw.js`, `manifest.webmanifest`, `icons/` | Icono en el móvil y uso sin conexión |
| `chart.umd.min.js`, `xlsx.full.min.js`, `figtree.woff2` | Librerías y tipo de letra, incluidas para no depender de internet |

## Qué espera del Excel

- Una hoja por año, con nombre `2019`, `2020`…, y una cabecera con los meses de `Ene` a `Dic`.
- Los bloques `Resumen`, `Ingresos`, `Gastos` y `Patrimonio`, en ese orden. Ingresos y Gastos acaban en `Total`; Patrimonio, en `Total invertido`.
- Cada fila entre `Patrimonio` y `Total invertido` es un activo. Si añades uno, aparece solo. Su tipo se deduce del nombre: `(RV)`, `(RF)`, `Oro`, `Cuentas`… Si no se reconoce, la app avisa y se elige en Ajustes.
- Debajo pueden ir las notas de cada mes, el detalle por banco y el bloque `Presupuesto`.
- Hay dos reglas de fechas para toda la app. Lo que tienes (Inicio, Cartera, colchón, objetivo y Futuro) es del mes en curso si ya tiene todos los saldos. Rentabilidad y Año a año también llegan a hoy si las inversiones vienen de Portfolio Performance; si no, al último mes cerrado. Lo que ingresas, gastas y ahorras llega siempre al último mes cerrado. Cada pantalla lo dice en la primera línea. El mes en curso no genera avisos.
- Un mes cuenta como cerrado cuando ha terminado (o es su último día), tiene `Rentab inv`, escrita o por fórmula, y el Excel se ha guardado ese último día o después. Un 0 cuenta como sin anotar. Si ha terminado y falta ese dato, sus saldos se muestran igual, pero no entran en las rentabilidades.
- La fila del bróker, por ejemplo `IB (RF)`, cuenta como efectivo. Sus bonos y letras cuentan como renta fija si el detalle de debajo tiene filas como `Bonos IB` o `Letras IB`.

## Cálculos

- **Rentabilidad**: cada mes, `Rentab inv` entre lo invertido al empezar más la mitad del dinero que entró o salió. Los meses se encadenan, así que aportar o retirar casi no la altera. El dinero que entra o sale se deduce de los saldos, porque los traspasos entre cuentas e inversión no siempre se anotan. Si falta la rentabilidad de un mes intermedio, se calcula con los saldos y se avisa.
- **TIR**: tiene en cuenta cuándo entró cada euro.
- **Caídas**: sobre la rentabilidad encadenada, no sobre el saldo.
- **Proyección**: 2.000 simulaciones en euros de hoy. Solo varía lo invertido; los vehículos no entran. La probabilidad es la de tener el objetivo en esa fecha.

## Comprobación del Excel

Antes de cambiar los datos, la app mira si faltan hojas, meses o la fila `Rentab inv`. Si falta algo, avisa y conserva lo anterior hasta que el usuario decida.

## Ajustes

- **Año a año**, en Futuro: cada año, lo que ahorras, lo que rinde lo acumulado y el total, sin azar y en euros de hoy, con los mismos supuestos que la gráfica. En negrita, lo que más pesa ese año.
- El objetivo queda fijo la primera vez que se abre la app, en 25 veces el gasto anual, y se cambia en Futuro.
- «Copia de ajustes» crea `ajustes-visor.json`, sin saldos y sin cifrar. Se recupera eligiéndolo con el botón de actualizar.
- No subas a este repositorio ni el Excel, ni el archivo de Portfolio Performance, ni la copia de ajustes: es público.

## Portfolio Performance

- Admite `.xml` (normal y con id) y `.portfolio` (binario, XML comprimido y con contraseña). La contraseña no se guarda.
- Coste FIFO por cartera con comisiones e impuestos de compra, resultado total y TIR, con las mismas reglas que el programa. Comprobado con sus pruebas oficiales.
- De los precios solo se guarda el de cada fin de mes y el último.
- Los cambios de divisa son los del BCE, a través de `api.frankfurter.dev`. Es la única conexión que hace la app, y solo envía divisas y fechas. Sin conexión se usan los cambios anotados en las operaciones.
- Los valores sin operaciones y con historial de precios, como un índice, sirven para comparar en Rentabilidad.

## Filas del Excel que salen de Portfolio Performance

Mientras un mes no está cerrado, las filas del Excel enlazadas con una cartera (Fondos RF, Acciones IB, Fondos RV, PP) usan el valor de Portfolio Performance: el último precio en el mes en curso y el de fin de mes en los ya terminados. Al guardar el Excel el último día del mes o después, con `Rentab inv` calculada, el mes se cierra y manda lo que ponga el Excel. Si el mes en curso aún no tiene saldos, los demás siguen como el mes anterior, descontando lo que hayas comprado. Qué fila va con cada cartera se elige en Ajustes. Las cifras para cerrar el mes en el Excel están en «Ver el mes completo».

## Rentabilidad por cartera

«Toda tu cartera» sale del Excel y, en los meses sin cerrar, también de Portfolio Performance. Las demás líneas salen de Portfolio Performance y acaban en ese mismo mes: usan el valor de cada fin de mes, en euros, y encadenan los meses con el método de Dietz. Si faltan precios antiguos, se usan los de tus operaciones y se avisa.

## Qué ha sumado y restado

Por cada inversión y año: valor final menos valor inicial, menos lo aportado, más dividendos, todo en euros y de Portfolio Performance. «Saldo en bróker» son los intereses y cargos anotados en las cuentas. El total es el mismo de «Año a año», y la diferencia entre ambos va en «Ajustes». Un año solo aparece si no faltan precios y esa diferencia no pasa del 1 % de lo invertido.

## Sincronización con el Mac

- `mac/instalar.sh`: crea en el Mac una miniaplicación que vigila los dos archivos. Al guardarlos, los cifra y sube la copia.
- `api/datos.mjs`: guarda las copias en un almacén privado de Vercel Blob, conectado a este proyecto. Solo recibe datos cifrados. La primera clave que escribe se queda registrada; las demás se rechazan.
- `sync.js`: baja las copias en el móvil y las descifra. La clave solo está en el Mac y en el móvil.

En el Terminal del Mac:

```
curl -fsSL https://visor-patrimonial.vercel.app/mac/instalar.sh | bash
```

Añade ` -s clave` al final para copiar otra vez la clave, ` -s subir` para subir ahora o ` -s quitar` para quitarlo. Para empezar con otra clave, borra `acceso.txt` del almacén, quita la aplicación e instálala de nuevo.

## Bloqueo

- Se activa en Ajustes. Con él, datos y ajustes se guardan cifrados (AES-GCM) en el dispositivo.
- La clave de cifrado se abre con el código o con Face ID / Touch ID (WebAuthn con la extensión PRF, iOS 18 o posterior). Face ID está ligado al dominio: si cambia la dirección de la app, hay que activarlo de nuevo.
- Un código de 4 números frena a quien coja el móvil desbloqueado. No resistiría a un experto con una copia de los datos.
- Si se olvida, se borra lo guardado y se vuelve a cargar el Excel.

## Pruebas

`node pruebas/probar.mjs` comprueba la lectura del Excel, el paso de un mes a otro y las pantallas en cuatro tamaños. Usa solo datos inventados (`pruebas/datos.mjs`). Para la parte de las pantallas hace falta Playwright; si no está, se la salta. Conviene pasarlas antes de subir cualquier cambio.
