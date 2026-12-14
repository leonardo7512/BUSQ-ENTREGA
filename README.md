# BUSQ-ENTREGA
BUSQUEDA

- `index.html`: Registrar Entrega v2.5 (usa el script operacional v2.7).
- `fotos-entregas.html`: **Fotos y Entregas v4.0** (2026-12-14). Busca una NV o pedido del Log REG V2,
  sube fotos en bloque (Fotos NV 1–3, Doc PPAL + Fotos 1–10, fotos de entrega), achica las fotos antes de
  subirlas y registra la entrega. Abre directo un registro con `?n=34712`.
- `apps-script/Index.html`: la misma página, para pegarla en Apps Script (el link de siempre …/exec la muestra; …/exec?n=34712 abre un registro).
- `apps-script/Codigo.gs`: el código de la aplicación web "Sistema de Fotos y Entregas" (Apps Script) que
  usa `fotos-entregas.html`. Copia de referencia: el que corre es el de Apps Script. La entrega y las fotos
  se escriben buscando el registro por su número justo antes de guardar (no por la fila), con candado.

- `apps-script/respaldo-v3.0/`: copia de la versión 3.0 que estaba antes (Código.gs e Index.html), por si hay que volver atrás.

Publicado en el proyecto de Apps Script **ENTREGAS MAS ACTUALIZACION**, implementación AKfycbw9YPVx… (el link de siempre).
