# Referencias de UI: plataformas que emiten certificados con QR

Capturas de las interfaces públicas de Certifier, Certopus, Accredible, Sertifier y Virtualbadge, para rediseñar `herramientas/cargador-planilla.html`.

Cada PNG se tomó con Playwright 1.65 y Chromium a 1280x900; las vistas móviles usan 390 px de ancho.

Cuando el panel de administración pide sesión, la referencia sale del centro de ayuda del proveedor, que publica capturas del panel real; el archivo indica la fuente en cada caso.

Las capturas son referencias de terceros: se guardan para leer patrones y no se reutilizan en el producto ni se redistribuyen fuera del repositorio.

## Cobertura

| Producto | Capturas | Carga masiva | Tabla | Resultado | Verificación pública | Móvil |
|---|---|---|---|---|---|---|
| Certifier | 5 | sí | sí | errores (texto) | no | no |
| Sertifier | 4 | sí | sí | sí (preview) | sí | no |
| Virtualbadge | 5 | sí | sí | sí | sí | sí |
| Certopus | 3 | no | no | no | sí | sí |
| Accredible | 2 | no | no | no | sí | sí |

## Certifier

### 01 · Flujo de emisión — `certifier/01-flujo-emision.png`
- Fuente: https://support.certifier.io/en/articles/10857242-how-to-issue-credentials-from-setup-to-delivery
- Qué se ve: el artículo del centro de ayuda muestra la lista de plantillas con un botón `+ Issue Credentials` resaltado sobre cada fila y, debajo, el texto que explica las tres decisiones del paso siguiente.
- Copiar: el primer paso elige el destino de la emisión (la plantilla) antes de tocar la planilla, y el artículo numera los pasos sobre la misma pantalla.
- No copiar: la captura vive dentro de un artículo de ayuda con barra lateral de navegación y tipografía de blog; el panel real queda a 640 px y no se lee a tamaño de trabajo.

### 02 · Elección de origen — `certifier/02-elegir-planilla-o-manual.png`
- Fuente: https://support.certifier.io/en/articles/10857242-how-to-issue-credentials-from-setup-to-delivery
- Qué se ve: modal `Select a credential template & add recipients` con dos tarjetas grandes, "Add recipients manually" (10 recipients) y "Upload via spreadsheet" (Uploading 142 recipients, Re-Upload file), un selector de plantilla, la casilla `I have the right to use the personal data of these recipients` y Cancel / Add Recipients.
- Copiar: dos caminos con el mismo peso visual, cada tarjeta con contadores vivos; la casilla de responsabilidad sobre datos personales antes de continuar; el botón primario cierra el modal con una sola acción.
- No copiar: el estado "Uploading 142 recipients" dentro de la tarjeta mezcla progreso de carga con la elección de origen, y el pie apila Cancelar y Agregar con la misma altura.

### 03 · Listado de certificados — `certifier/03-tabla-certificados.png`
- Fuente: https://support.certifier.io/en/articles/10904902-how-to-manage-credentials-editing-tracking-and-resending
- Qué se ve: tabla `All Credentials` con columnas Name, Email, Credential Template, Issue Date, Status, Expiration Date, Scheduled Date y Actions, botón `Column settings`, botón Filter y paginación 100/page.
- Copiar: la configuración de columnas (ocultar, fijar, reordenar) al costado de la tabla; el filtro por estado y fecha; una acción "View" por fila cuando el detalle no entra en la celda.
- No copiar: ocho columnas con texto chico y direcciones de correo completas; el nombre y el email repiten información y empujan las fechas y los estados fuera de la lectura rápida.

### 04 · Acciones sobre la selección — `certifier/04-tabla-exportar.png`
- Fuente: https://support.certifier.io/en/articles/10904902-how-to-manage-credentials-editing-tracking-and-resending
- Qué se ve: casillas por fila, menú `Export` con All filter / Custom / Selected y el ítem `Generate export`; debajo, la nota de que el archivo se descarga en minutos desde Export History.
- Copiar: las acciones masivas aparecen solo cuando hay selección y se agrupan en un menú, no en cuatro botones sueltos; la exportación se comunica como asíncrona con historial.
- No copiar: el menú se abre encima de las filas y tapa los datos que el operador está seleccionando.

### 05 · Errores de planilla — `certifier/05-errores-planilla.png`
- Fuente: https://support.certifier.io/en/articles/10774173-troubleshooting-spreadsheet-upload-errors
- Qué se ve: artículo `Troubleshooting: Spreadsheet Upload Errors` con la lista de causas: formato distinto de CSV o XLSX, archivo sin registros o con menos de una columna, registro sin email válido, y columna sin encabezado.
- Copiar: la taxonomía de errores como checklist previo a la carga; cada causa nombra el arreglo, no solo el síntoma.
- No copiar: el error vive en la documentación y no en la pantalla; el operador tiene que salir de la herramienta para entender qué falló.

## Sertifier

### 01 · Destinatarios vacío — `sertifier/01-destinatarios-vacio.png`
- Fuente: https://help.sertifier.com/how-to-create-recipient-list
- Qué se ve: pestaña Recipients en cero (Total 0, grilla vacía con una fila `Add Recipient`) y, debajo, el modal `Import from Lists` con listas guardadas, recuento de destinatarios y credenciales enviadas por lista.
- Copiar: el estado vacío ofrece la acción dentro de la grilla y suma el atajo de reutilizar listas con su recuento; el operador ve qué va a importar antes de tocar el botón.
- No copiar: el globo del chat de soporte tapa la esquina inferior derecha del modal.

### 02 · Carga de planilla — `sertifier/02-carga-planilla.png`
- Fuente: https://help.sertifier.com/how-do-i-add-recipients
- Qué se ve: explicación de las tres vías (Upload Recipients, Import From Recipients, Import From Lists) y el panel `Upload Recipients` con la regla del archivo —nombre del destinatario obligatorio, formato .xlsx o .csv— y la zona de arrastre.
- Copiar: la regla del archivo escrita dentro del panel de carga, no en un tooltip; la zona de arrastre convive con el recordatorio de formato y de campo obligatorio.
- No copiar: el panel de carga aparece después de tres párrafos y el globo de soporte tapa el borde derecho del panel.

### 03 · Preview antes de emitir — `sertifier/03-preview-credential.png`
- Fuente: https://help.sertifier.com/what-is-the-preview
- Qué se ve: pantalla `Preview and Send` con el certificado renderizado —QR visible arriba a la derecha—, botones Add to LinkedIn, Verify Credential y Download Credential, selector Credential/Email, Schedule for Later, Send a Test Credential y Send.
- Copiar: el QR aparece en el preview antes de emitir, con el botón Verify Credential al lado; el envío de prueba y la programación están en la misma barra que el envío final.
- No copiar: tres acciones primarias compiten en la barra superior (Schedule, Test, Send) con el mismo peso.

### 04 · Verificación pública — `sertifier/04-verificacion-publica.png`
- Fuente: https://help.sertifier.com/how-can-i-verify-my-certificate
- Qué se ve: el correo del destinatario con el bloque `Or scan the QR code` y el QR debajo del botón `My Credential`; abajo, la página de la credencial con el certificado, el CTA azul y el campo `Please enter a credential ID`.
- Copiar: el QR acompaña al botón y no lo reemplaza; la página de la credencial repite el identificador y el emisor junto al certificado.
- No copiar: la página pública muestra el nombre del destinatario en el texto de la captura de ejemplo; en producción conviene un encabezado con el estado de verificación antes que el nombre.

## Virtualbadge

### 01 · Carga de CSV — `virtualbadge/01-carga-csv.png`
- Fuente: https://help.virtualbadge.io/article/uploading-recipients
- Qué se ve: pestaña Recipients del certificado con `Drop your CSV file below` —una columna con los emails, máximo 20 MB—, enlaces `download a file` y `Download sample`, botones Add single / Continue deshabilitado, y el panel lateral con el recorrido Basic Details, Designer, Recipient Experience, Recipients, Overview.
- Copiar: el contrato del archivo escrito en la zona (una columna, 20 MB) y el ejemplo descargable al lado; el primario permanece deshabilitado hasta que hay archivo válido; el recorrido del certificado se ve a la izquierda.
- No copiar: la zona de carga ocupa la pantalla completa y el listado de destinatarios queda debajo, fuera de vista.

### 02 · Tabla de destinatarios y estados — `virtualbadge/02-tabla-destinatarios.png`
- Fuente: https://help.virtualbadge.io/article/certificate-and-badge-status
- Qué se ve: lista de destinatarios con Recipient Name, Email, Exam date, Course Name, Credential Status y Email Status, y debajo la explicación de los estados Not Generated, Generating, Generated, Claimed, Revoked, Insufficient Funds, Pending y Bounced.
- Copiar: dos columnas de estado separadas —generación y entrega del correo— con chip por estado; la explicación de los estados acompaña a la tabla en la misma pantalla.
- No copiar: los estados se explican con párrafos debajo de la tabla; en la herramienta conviene el chip con tooltip y el filtro por estado.

### 03 · Página de entrega — `virtualbadge/03-pagina-de-entrega.png`
- Fuente: https://help.virtualbadge.io/article/recipient-view-page
- Qué se ve: vista del destinatario con `Your certificate is ready`, el certificado, la ficha con Certificate, Issued by, Identification number e Issue date, los botones de LinkedIn y redes, el enlace de validación, el PDF y las billeteras.
- Copiar: la ficha de metadatos agrupada y el par `Validation` + `PDF` como acciones separadas; el identificador visible bajo el título y no escondido al pie.
- No copiar: la ficha usa etiquetas en gris muy claro y valores en negro sin jerarquía; el bloque de compartir compite con la descarga.

### 04 · Portal de validación — `virtualbadge/04-validacion-publica.png`
- Fuente: https://www.virtualbadge.io/certificate-validator
- Qué se ve: `Welcome to the verification portal` con un solo campo `Valid identification number` y el botón Verify, un separador "or" y la zona `Do you already have the document?` para arrastrar un PDF o PNG.
- Copiar: una sola tarea por pantalla, dos caminos separados por un "or" explícito y el botón primario pegado al campo.
- No copiar: la zona de arrastre duplica el peso visual del campo de texto; el camino recomendado no está marcado.

### 05 · Portal de validación en móvil — `virtualbadge/05-validacion-movil.png`
- Fuente: https://www.virtualbadge.io/certificate-validator
- Qué se ve: a 390 px el portal apila título, campo y zona de arrastre a ancho completo, con el botón Verify convirtiéndose en barra bajo el campo.
- Copiar: el campo y su botón se apilan sin perder el orden de lectura; los márgenes laterales se mantienen y el texto del campo no se recorta.
- No copiar: la zona de arrastre queda debajo del pliegue y el título ocupa tres líneas.

## Certopus

### 01 · Portal de verificación — `certopus/01-verificacion-publica.png`
- Fuente: https://certopus.com/verify
- Qué se ve: portal con dos columnas, `File Based Verification (Recommended)` con una caja de carga punteada y, a la derecha, la búsqueda `Enter credential ID or email address` con botón de flecha y dos enlaces de ayuda.
- Copiar: dos caminos de verificación en paralelo con el recomendado rotulado; los enlaces de ayuda debajo del campo responden la duda en el lugar.
- No copiar: el 60% del alto queda vacío y los dos caminos tienen el mismo tamaño aunque uno esté recomendado.

### 02 · Portal de verificación en móvil — `certopus/02-verificacion-movil.png`
- Fuente: https://certopus.com/verify
- Qué se ve: a 390 px la caja de carga queda primero y la búsqueda por ID baja al tercio inferior, con el texto del campo cortado ("Enter credential ID or emai").
- Copiar: los dos caminos sobreviven al apilado y los enlaces de ayuda se mantienen legibles.
- No copiar: en móvil el orden se invierte respecto del escritorio y el placeholder se corta; la búsqueda por ID debería ir primero.

### 03 · Panel del editor — `certopus/03-panel-diseno.png`
- Fuente: https://help.certopus.com/en/articles/9054495-how-to-design-a-custom-certificate
- Qué se ve: el panel del editor con riel de íconos a la izquierda, configuración del certificado, el bloque `Certificate Design` señalado, la barra de pasos al pie (Upload, Assign Recipients, Customize, Send) y Next step / Save changes arriba a la derecha.
- Copiar: los cuatro pasos del recorrido visibles al pie y una sola acción primaria en la barra superior.
- No copiar: el paso activo del recorrido no se distingue del resto y la configuración lateral usa etiquetas de 10 px.

## Accredible

### 01 · Credencial pública — `accredible/01-verificacion-publica.png`
- Fuente: https://www.credential.net/d228005c-f018-4f2d-b532-82d8c5be5963
- Qué se ve: página de credencial de ejemplo con la banda verde `This is a Demo Credential` y la aclaración `Real credentials don't have this banner`, la miniatura del certificado, el certificado a la derecha y el pie con `Certificate: 10000005`.
- Copiar: el entorno de demostración se marca en la cabecera y se explica cómo se ve una credencial real; el certificado es la pieza dominante y los metadatos van debajo.
- No copiar: la banda de demo empuja la credencial fuera del primer pantallazo y el identificador queda en letra chica al pie.

### 02 · Credencial pública en móvil — `accredible/02-verificacion-movil.png`
- Fuente: https://www.credential.net/d228005c-f018-4f2d-b532-82d8c5be5963
- Qué se ve: a 390 px la banda de demo ocupa el primer tercio, el certificado se escala al ancho y una barra fija al pie ofrece `Add to LinkedIn` y `Share`.
- Copiar: la barra fija de compartir resuelve la acción principal del destinatario en móvil sin tapar el certificado.
- No copiar: la banda de demo y el aviso de cookies consumen media pantalla antes de mostrar la credencial.

## Lo que no se pudo capturar

- Accredible: el centro de ayuda es un portal Salesforce que pide login para el índice y las búsquedas, y el alta de credenciales vive detrás de la cuenta. Quedan la credencial pública y su vista móvil.
- Certifier: el panel de administración pide sesión. La carga y la tabla salen de las capturas publicadas en su centro de ayuda; la página pública de verificación se descartó porque las credenciales de ejemplo están emitidas a personas con nombre y apellido.
- Certopus: el centro de ayuda no publica artículos de carga masiva ni de listado de certificados. Quedan el portal de verificación, su vista móvil y el panel del editor.
- Virtualbadge, Sertifier y Certifier no muestran la tabla de errores por fila en material público; el patrón de error se reconstruye desde la documentación.

## Qué le falta a nuestra pantalla

- Jerarquía: abrimos con una zona de arrastre de 1100x190 px y el resto del alto vacío; Certifier y Sertifier primero dicen a quién se emite y después piden el archivo.
- Contrato del archivo: nuestro texto dice "Arrastra la planilla .xlsx o haz clic" y deja las columnas en una tabla de 13 px; Virtualbadge escribe una columna, 20 MB y el ejemplo descargable dentro de la zona.
- Densidad: la tabla de Revisión esconde el encabezado y no muestra total de filas ni de columnas; Certifier agrega contador, paginación y configuración de columnas al costado.
- Estados: tenemos fase vacío, revisión y resultado, pero falta el estado "leyendo archivo" con progreso por fila y el bloqueo del primario hasta que la planilla sea válida.
- Errores: mostramos problemas por fila sin agrupar; el patrón de Certifier es un resumen de causas arriba y el detalle por fila debajo, con el arreglo al lado del síntoma.
- Resultado: nuestro resumen es una línea de texto y una barra "Cargando X de Y"; Virtualbadge separa generación y entrega en dos columnas de estado persistentes.
- QR: lo dibujamos a 122 px en la celda de la tabla y recién después de emitir; Sertifier lo muestra en el preview antes de confirmar, con el botón Verify Credential al lado.
- Confirmación: nuestra barra fija dice "Carga certificados en la base" y dispara; falta el paso con la casilla de responsabilidad sobre datos personales que usa Certifier.
- Textos: "Comprobando destino", "Comprobando base" y "Carga certificados en la base" describen el sistema, no la tarea del operador; las referencias hablan de destinatarios y de envío.
- Espacio: el contenedor de 76 rem con una sola tarjeta deja el alto sin usar; el portal de Certopus usa dos columnas y el patrón se puede replicar con la zona de carga a la izquierda y el contrato de columnas a la derecha.
- Móvil: nuestras filas se vuelven fichas con etiquetas, que es el camino correcto, pero el QR de 122 px ocupa una ficha entera; conviene el QR al costado del título como en Sertifier y Accredible.
- Verificación: nuestra landing de verificación no está en estas referencias; el patrón repetido es un campo de ID con el botón pegado, un "or" para subir el documento y el estado de verificación como encabezado.
