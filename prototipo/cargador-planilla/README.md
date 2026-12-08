# Prototipo: cargador de planillas

Herramienta local descartable para cargar certificados desde un .xlsx de dos hojas. Lee las dos hojas en una sola subida, valida cada una, muestra la revisión antes de escribir, inserta en Supabase y muestra el código y el QR de cada certificado.

No es la herramienta final.

## Uso

```
cd prototipo/cargador-planilla
npm install
npm start          # http://127.0.0.1:4747
```

La página entrega la plantilla en **Plantilla .xlsx**: un libro con las dos hojas, los encabezados y las columnas de fecha con formato dd/mm/aaaa.

## Contrato de la planilla

| Hoja | Tabla | Columnas |
|---|---|---|
| Capacitaciones | `capacitacion` | `cursante_nombre`*, `nombre_capacitacion`, `fecha_emision`*, `fecha_expiracion` |
| Sellos | `sello` | `empresa_nombre`*, `tipo_certificado`, `fecha_emision`*, `fecha_expiracion` |

`*` obligatorias. Las fechas aceptan serial de Excel (sistemas 1900 y 1904), `dd/mm/aaaa` y `aaaa-mm-dd`. Las columnas `id`, `codigo`, `created_at` y `qr_url` se ignoran: las completa la base.

## Variables

Del `.env` del repo: `VITE_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `PUBLIC_VERIFICATION_URL`.

Nombres de tabla, con sus valores por defecto: `TABLA_CAPACITACION` (`capacitacion`) y `TABLA_SELLO` (`sello`). Sirven para apuntar a tablas de prueba sin tocar código.

## Reglas

- Cada hoja se valida y se escribe en su tabla.
- Hoja vacía: no se escribe.
- Fila con un problema: no se escribe, el resto de la hoja sí.
- Fila repetida dentro del archivo: la segunda no se escribe.
- Un POST por fila: una fila rechazada por la base no tumba el resto.
- Después de escribir consulta `codigo` y `qr_url` cada 2 s durante 30 s.

## Prueba

```
node prueba/armar-planilla.mjs prueba/planilla-prueba.xlsx
node prueba/correr-ui.mjs prueba/planilla-prueba.xlsx     # requiere PUPPETEER_DESDE
node prueba/limpiar.mjs CBHE-C-xxxx CBHE-S-yyyy
```

`correr-ui.mjs` sube la planilla a la página real y deja dos capturas en `prueba/capturas/`.

## Lo que no hace

- No corrige filas ni permite editarlas antes de escribir.
- No borra certificados ni deshace una carga desde la página.
- No deduplica contra la base: dos cargas del mismo archivo emiten dos veces.
- No guarda historial de cargas.
