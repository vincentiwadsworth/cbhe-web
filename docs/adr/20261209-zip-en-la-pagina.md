# 2026-12-09 — El ZIP de QR se arma en la página

- Fecha: 2026-12-09
- Estado: aceptada

## Contexto

La página abre por `file://` desde una carpeta con sólo el HTML. Una biblioteca de ZIP agrega una dependencia de ejecución que el artefacto no puede resolver sin red ni módulos locales. Bajar todos los QR en un archivo es un requisito de la herramienta.

## Decisión

- La pantalla arma el ZIP con los PNG que descarga, sin bibliotecas.
- Escribe los encabezados locales, el directorio central y el fin del archivo sobre un `Blob`.
- Usa el método `store`: los PNG ya vienen comprimidos.
- Los nombres van en UTF-8 con la bandera de idioma del encabezado.
- Si un PNG no se puede bajar, no se entrega un ZIP incompleto.

## Consecuencias

- El ZIP pesa lo mismo que sus imágenes.
- Los acentos se leen en cualquier extractor.
- El ZIP se arma en memoria; la carga típica de 10 a 20 filas no justifica streaming.
- Cada descarga pide los PNG a Storage otra vez; Storage responde con `Access-Control-Allow-Origin: *` y la página abierta por `file://` los puede leer.
- El código del ZIP —CRC32 y cabeceras— vive en la página y se mantiene con ella.

## Alternativas descartadas

- Biblioteca de ZIP embebida: agrega peso al archivo y una dependencia que versionar, contra el requisito de abrir sin red.
- Compresión deflate: los PNG ya están comprimidos; recomprimir suma CPU y no reduce el peso.
