# Prototipo: cargador de planillas

Herramienta local descartable para cargar certificados desde un .xlsx: valida las filas, muestra los problemas por fila antes de escribir, inserta en Supabase y muestra el código y el QR de cada certificado emitido.

No es la herramienta final y no reemplaza el alta desde Supabase Studio.

## Uso

```
cd prototipo/cargador-planilla
npm install
npm start          # http://127.0.0.1:4747
```

El servidor lee `VITE_SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `PUBLIC_VERIFICATION_URL` del `.env` del repo. La clave secreta queda en el proceso local: el navegador nunca la recibe.

Columnas que reconoce (los alias y las mayúsculas no importan):

| tabla | columnas |
|---|---|
| capacitacion | `cursante_nombre`*, `nombre_capacitacion`, `fecha_emision`*, `fecha_expiracion` |
| sello | `empresa_nombre`*, `tipo_certificado`, `fecha_emision`*, `fecha_expiracion` |

`*` obligatorias. Las fechas aceptan serial de Excel (sistemas 1900 y 1904), `dd/mm/aaaa` y `aaaa-mm-dd`. Las columnas `id`, `codigo`, `created_at` y `qr_url` se ignoran si vienen en el archivo: las completa la base.

## Qué hace con cada fila

- Campo obligatorio vacío o fecha imposible: la fila no se escribe.
- `fecha_expiracion` anterior a `fecha_emision`: la fila no se escribe.
- Fila repetida dentro del archivo: la segunda no se escribe.
- Inserta de a una fila por pedido, así una fila que la base rechaza no tumba el resto.
- Después de escribir consulta `codigo` y `qr_url` cada 2 s durante 30 s.

## Prueba

```
node prueba/armar-planilla.mjs prueba/planilla-prueba.xlsx
node prueba/correr-ui.mjs prueba/planilla-prueba.xlsx     # requiere PUPPETEER_DESDE
node prueba/limpiar.mjs CBHE-C-xxxx CBHE-C-yyyy
```

`correr-ui.mjs` sube la planilla a la página real y deja dos capturas en `prueba/capturas/`.

## Lo que el prototipo no hace

- No corrige filas ni permite editarlas antes de escribir.
- No borra certificados ni deshace una carga.
- No deduplica contra la base: dos cargas del mismo archivo emiten dos veces.
- No maneja sello y capacitación en la misma planilla.
- No guarda historial de cargas.
