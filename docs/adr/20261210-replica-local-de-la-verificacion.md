# 2026-12-10 — La verificación de demostración es una réplica local

- Fecha: 2026-12-10
- Estado: aceptada

## Contexto

El cargador emite filas de demostración en las tablas copia para no tocar los certificados reales. El QR de esas filas codifica la URL pública de la web de verificación, y esa página consulta las tablas reales: el código de demostración no existe ahí y el escaneo termina en "Certificado No Encontrado".

La herramienta se entrega por correo y se usa sin nadie que explique nada. Abre por `file://`, con los archivos de su carpeta, sin servidor propio.

## Decisión

- La herramienta muestra la web de verificación con los datos de la fila de demostración, dentro del archivo y sin consultar la base.
- La página parte de una copia del HTML compilado de la web de verificación, con sus hojas de estilo y sus fuentes, pegada dentro del cargador una sola vez.
- La copia conserva clases, identificadores y estructura. Sólo se reemplaza el script que consulta la base por uno que escribe los datos de la fila.
- La página tiene dos entradas: la miniatura del QR y el enlace `Ver la web de verificación` de la fila emitida.
- La tarjeta lleva el chip `Demostración`: el sistema funciona y la credencial no es válida.
- La página muestra el estado de la fila, vigente o vencido, según su fecha de expiración.
- La plantilla descargable trae una fila de ejemplo por hoja. La herramienta reconoce esa fila tal cual y no la emite.

## Consecuencias

- El archivo del cargador crece con el HTML, las hojas de estilo y las fuentes del sitio.
- La réplica no sigue al sitio: un cambio de estilos en la web no aparece en la herramienta.
- La demostración no escribe en las tablas reales y el prospecto puede repetirla sin consumir códigos.
- La fila de ejemplo se reconoce por el cursante o la empresa y por el detalle, sin la fecha. Cambiar la fecha no la desactiva; cambiar el nombre la convierte en una fila real.
- La réplica muestra qué ve quien verifica, no prueba que el QR resuelva. Eso sigue dependiendo de la base y de la red.
- La herramienta no avisa que el QR codifica la URL pública. La marca `Demostración` cumple esa función: un QR de demostración verificado fuera de la herramienta cae en la página publicada, que no tiene ese código.

## Alternativas descartadas

- Abrir la URL pública desde el QR: el código de demostración vive en las tablas copia y la web publicada consulta las reales, así que el prospecto veía "Certificado No Encontrado".
- Publicar una ruta de demostración en el sitio: la herramienta deja de abrir sola por `file://` y suma una rama de demostración a la página de producción.
- Emitir en las tablas reales y borrar al terminar: una limpieza fallida deja certificados de prueba públicos y consume códigos reales.
- Regenerar la réplica desde el sitio en cada cambio: agrega un paso que nadie corre y no cambia lo que el prospecto ve.
