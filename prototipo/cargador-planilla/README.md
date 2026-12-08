# Prototipo: cargador de planillas

Herramienta local descartable para cargar certificados desde un .xlsx de dos hojas. Lee las dos hojas en una sola subida, valida cada una, marca lo que ya está cargado, muestra la revisión antes de escribir, inserta en Supabase y muestra el código y el QR de cada certificado.

No es la herramienta final.

## Uso

```
cd prototipo/cargador-planilla
npm install
npm start          # http://127.0.0.1:4747
```

La página entrega la plantilla en **Descargar plantilla**: un libro con las dos hojas, los encabezados y las columnas de fecha con formato dd/mm/aaaa.

## Contrato de la planilla

| Hoja | Tabla | Columnas |
|---|---|---|
| Capacitaciones | `capacitacion` | `cursante_nombre`*, `nombre_capacitacion`, `fecha_emision`*, `fecha_expiracion` |
| Sellos | `sello` | `empresa_nombre`*, `tipo_certificado`, `fecha_emision`*, `fecha_expiracion` |

`*` obligatorias. Las fechas aceptan serial de Excel (sistemas 1900 y 1904), `dd/mm/aaaa` y `aaaa-mm-dd`. Las columnas `id`, `codigo`, `created_at` y `qr_url` se ignoran: las completa la base.

## Variables

`npm start` carga el `.env` del repo con `--env-file-if-exists=../../.env`. El proceso lee el entorno y no lo busca por su cuenta: sin `.env` arranca igual y el primer pedido informa qué variable falta.

Del `.env`: `VITE_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `PUBLIC_VERIFICATION_URL`.

Nombres de tabla, con sus valores por defecto: `TABLA_CAPACITACION` (`capacitacion`) y `TABLA_SELLO` (`sello`). El navegador manda la clave de la hoja; el servidor resuelve la tabla con estas variables.

## Reglas

- Antes de escribir, cada hoja consulta su tabla y marca **Ya cargada** la fila que ya está, con su código. La comparación es por nombre + motivo + fecha de emisión (empresa + tipo + fecha en Sellos), sin mayúsculas, acentos ni espacios de más.
- Las filas ya cargadas no se escriben. La casilla **Incluir ya cargadas** las escribe igual; arranca apagada.
- Cada hoja se escribe y se informa por separado: `Capacitaciones · 3 escritas`, `Sellos · 0 escritas` con el error de la hoja arriba de su tabla.
- Si una hoja falla, la otra queda escrita. El botón **Reintentar** aparece solo en la hoja que no se escribió y escribe únicamente esas filas.
- Cada fila queda en uno de cinco estados: **Lista**, **Escribiendo…**, **Escrita**, **Ya cargada** o **Con problemas**. La escritura rechazada por la base cuenta como **Con error**.
- Fila con un problema: no se escribe; el resto de la hoja sí.
- Fila repetida dentro del archivo: la segunda queda con problemas.
- Un POST por fila.
- Después de escribir consulta `codigo` y `qr_url` cada 2 s durante 30 s.

## Prueba

```
node prueba/armar-planilla.mjs prueba/planilla-prueba.xlsx
node prueba/correr-ui.mjs prueba/planilla-prueba.xlsx     # requiere PUPPETEER_DESDE
node prueba/limpiar.mjs CBHE-C-xxxx CBHE-S-yyyy
```

El runner deja cuatro capturas en `prueba/capturas`: vacío, revisión, resultado y reintento. Levanta el servidor en el puerto 4748 y lo reinicia entre fases: escribe Capacitaciones con `TABLA_CAPACITACION=capacitacion_inexistente` para que PostgREST devuelva el error, y vuelve a la tabla real para el reintento.

El libro de prueba espera una fila `PROTOTIPO PRUEBA 000` ya cargada en `capacitacion`: la hoja trae la misma fila con otras mayúsculas, un acento y espacios de más.

## Lo que no hace

- No corrige filas ni permite editarlas antes de escribir.
- No borra certificados ni deshace una carga desde la página.
- No guarda historial de cargas.
- La consulta de duplicados trae hasta 1000 filas por tabla.
