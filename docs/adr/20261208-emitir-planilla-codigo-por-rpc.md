# 2026-12-08 — La emisión por lote pide el código a la base

`emitir-planilla` genera el código con `generate_capacitacion_code()` o `generate_sello_code()` por RPC y lo manda en el INSERT, en vez de insertar sin `codigo` y dejárselo al trigger `set_*_code`.

## Por qué

Una copia de tabla se crea con `LIKE ... INCLUDING ALL`, que no copia triggers: la copia sólo genera códigos si alguien los agrega a mano. Pedir el código a la base deja una sola fuente para el formato y funciona con o sin trigger, porque el trigger respeta un `codigo` explícito.

## Consecuencias

- Cada fila cuesta dos pedidos a PostgREST: el RPC y el INSERT. Entre los dos, otra emisión puede quedarse con el mismo código y el INSERT pierde por el UNIQUE; esa fila vuelve con su error y las demás siguen.
- Si el INSERT falla, el código generado se pierde y la siguiente emisión pide otro.
- `generate_*_code()` verifica colisión contra `capacitacion` y `sello`; en una copia, la única garantía es el UNIQUE de esa copia.
- Una tabla nueva que emita certificados necesita su función generadora expuesta por RPC.
- Los INSERT desde Studio y otros clientes siguen usando el trigger.
- La función se despliega sin JWT y escribe con la clave de servicio: cualquier llamador de internet emite certificados en las tablas configuradas. La lista de tablas y el rechazo de columnas del sistema limitan dónde y qué se escribe, no quién llama.
