# 2026-12-09 — El ZIP de QR se arma en la página

La pantalla arma el ZIP con los PNG que ya descargó, sin compresión y sin bibliotecas: escribe los encabezados locales, el directorio central y el fin del archivo sobre un `Blob`.

## Por qué

La página abre por `file://` desde una carpeta con sólo el HTML. Una biblioteca de ZIP agrega una dependencia de ejecución que el artefacto no puede resolver sin red ni módulos locales.

## Consecuencias

- El ZIP usa el método `store`: los PNG ya están comprimidos y el archivo pesa lo mismo que sus imágenes.
- Los nombres van en UTF-8 con la bandera de idioma del encabezado, para que los acentos se lean en cualquier extractor.
- El ZIP se arma en memoria; la carga típica de 10 a 20 filas no justifica streaming.
- Cada descarga pide los PNG a Storage otra vez; Storage responde con `Access-Control-Allow-Origin: *` y la página abierta por `file://` los puede leer.
- Si un PNG no se puede bajar, no se entrega un ZIP incompleto.
