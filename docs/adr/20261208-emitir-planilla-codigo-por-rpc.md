# 2026-12-08 — La emisión por lote pide el código a la base

`emitir-planilla` genera el código con `generate_capacitacion_code()` o `generate_sello_code()` por RPC y lo manda en el INSERT, en vez de insertar sin `codigo` y dejárselo al trigger `set_*_code`.

## Por qué

Las tablas de prueba son copias de columnas: `LIKE ... INCLUDING ALL` no copia triggers, así que ahí el trigger no genera códigos y la emisión fallaría. Pedir el código a la base deja una sola fuente para el formato y la colisión, y funciona con o sin trigger porque el trigger respeta un `codigo` explícito.

## Consecuencias

- Cada fila cuesta dos pedidos a PostgREST: el RPC y el INSERT. Entre los dos, otra emisión puede quedarse con el mismo código y el INSERT pierde por el UNIQUE; esa fila vuelve con su error y las demás siguen.
- Una tabla nueva que emita certificados necesita su función generadora expuesta por RPC.
- Los INSERT desde Studio y otros clientes siguen usando el trigger.
- La función se despliega sin JWT y escribe con la clave de servicio: cualquier llamador de internet emite certificados en las tablas configuradas. La lista de tablas y el rechazo de columnas del sistema limitan dónde y qué se escribe, no quién llama.
