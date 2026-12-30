# Pruebas de sincronización entre pestañas / dispositivos

Corren la app en Chromium (Playwright) contra `backend-AppsScript.gs` **real**
ejecutado sobre un Google Sheet simulado en memoria (`gas-server.js`) — no
tocan la planilla de producción.

Preparar las dos copias de la app (la actual, y opcionalmente la de un commit
viejo para simular una pestaña con la versión anterior):

```
cd tests/sincronizacion
sed -e "s#^const STATE_API_URL = '.*';#const STATE_API_URL = 'http://127.0.0.1:8770/';#" \
    -e "s#^const API_SECRET = '.*';#const API_SECRET = 'test';#" ../../index.html > nuevo.html
git show <commit-viejo>:index.html | sed -e "s#^const STATE_API_URL = '.*';#const STATE_API_URL = 'http://127.0.0.1:8770/';#" \
    -e "s#^const API_SECRET = '.*';#const API_SECRET = 'test';#" > viejo.html
node sync-tests.js
node funciones-tests.js   # costos fijos, adelantos, firmas/OP, buscador
node iva-tests.js         # estado de resultados sin IVA, cuadro de IVA, retenciones/percepciones (X-790)
node resultados-tests.js  # Resultados del mes y Resumen anual: estado de resultados, flujo, impuestos, indicadores
node costosfijos-tests.js # costos fijos desde "Cargar gasto": concepto, mes, grilla
node facturas-tests.js     # leer facturas en PDF al cargar un gasto (necesita `npm i -g pdfjs-dist@3.11.174`; FACTURAS_REALES=<carpeta> para probar PDF reales)
node echeq-apagar-tests.js  # eCheq (Cargar gasto, Pagar al proveedor, hoja del viernes), orden de A pagar y calendario del viernes
```

(`nuevo.html` / `viejo.html` son copias generadas — no se commitean.)

## `importar-pagos-tests.js`

Prueba "Importar pagos" (planilla de Xubio). Además de Playwright necesita
SheetJS instalado global (`npm i -g xlsx@0.18.5`): la app lo carga de cdnjs y
la prueba lo sirve local en su lugar; también lo usa para armar las planillas
de prueba.
