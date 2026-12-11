# 2026-12-10 — La plantilla viaja como archivo embebido

- Fecha: 2026-12-10
- Estado: aceptada

## Contexto

La planilla que el operador descarga necesita encabezados en negrita, sin líneas de grilla y anchos de columna. La librería que escribe el xlsx desde la página escribe datos, no estilos.

## Decisión

- La plantilla es un xlsx armado una vez, con las dos hojas, sus estilos y una fila de ejemplo, y viaja como dato dentro del cargador.
- El botón la descarga tal cual; no la regenera.
- La fila de ejemplo lleva el nombre que la herramienta reconoce y no se emite.

## Consecuencias

- La fecha de la fila de ejemplo es la del día en que se armó el archivo.
- Cambiar encabezados, columnas o estilos exige rehacer el archivo y volver a embeberlo.
- Las columnas del archivo y las del código pueden separarse si alguien edita una sola de las dos partes.

## Alternativas descartadas

- Generar el xlsx con la librería de la página: los encabezados salen sin negrita y no se controlan las grillas.
- Armar el xlsx a mano con el empaquetador de ZIP de la página: reproduce los estilos, pero suma cien líneas de XML de hoja de cálculo al cargador.
