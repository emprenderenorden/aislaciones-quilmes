# Aislaciones Quilmes — sistema de gestión

## Qué es este repo

Una sola app (`index.html`): HTML + CSS + JS embebido, sin build ni dependencias.
El "backend" es un Google Apps Script (`backend-AppsScript.gs`) que lee/escribe
un Google Sheet — `index.html` le pega por HTTP (`STATE_API_URL` + `API_SECRET`,
ver el bloque `BACKEND` del script). Si `STATE_API_URL` está vacío, la app
funciona 100% en memoria (sin persistencia) — así es como se prueba sin tocar
los datos reales.

## Cómo trabajamos (acordado con el dueño)

- Para cada pedido de cambio: primero analizar el código actual y el problema,
  después plantear la propuesta concreta (diagnóstico + qué se va a tocar) y
  recién con el OK explícito del dueño, implementar.
- Todo el trabajo se commitea y pushea directo a `main` (no hay rama de
  desarrollo intermedia ni PRs — el dueño lo pidió así explícitamente).
- Antes de commitear una función nueva o un cambio de UI, probarlo en un
  navegador real (Playwright con Chromium, ya preinstalado en el entorno).
  Para no tocar el Google Sheet de producción: copiar `index.html` a un
  directorio aparte (scratchpad) y vaciar `STATE_API_URL` en esa copia antes
  de servirla — así corre en memoria y ningún test pisa datos reales.
- Los cambios al backend (`backend-AppsScript.gs`) NO se aplican solos: hay
  que pegar el archivo entero en el editor de Apps Script del Sheet real y
  volver a desplegarlo a mano. El dueño pidió agrupar varios cambios de
  backend y hacer un solo redeploy en vez de uno por feature — ver el
  checklist de abajo.

## Redeploy de Apps Script — pendiente

El dueño confirmó (11/09) que el redeploy con el `SECRET` corregido **sí**
se hizo, y que ese redeploy incluyó estos campos de esquema (ya estaban en
`backend-AppsScript.gs` en ese momento) — se dan por desplegados:

- [x] `trabajadores`: campo `sueldoMensual`.
- [x] `obras`: campo `jornalesConfigJSON` (asignación de trabajadores +
      horas extra por obra).
- [x] `stock`: campos `categoria` y `stockMinimo`.
- [x] `obras`: campo `comisionOverrideJSON` (comisión del vendedor editable
      puntualmente en la obra).
- [x] `movimientosFima`: campo `subcategoria`.

El dueño confirmó (20/09) que además se hizo el redeploy que agrupaba los
siguientes cuatro cambios de esquema — pegó `backend-AppsScript.gs`
completo en el editor de Apps Script y creó una nueva versión de la
implementación:

- [x] Fix de `doPost` para que un timeout del lock devuelva un error
      prolijo (`lock_timeout`) en vez de romperse sin formato.
- [x] `ordenesCompra`: campo `moneda` (para las OC cargadas en dólares).
- [x] `movimientosFima`: campo `id`.
- [x] `ordenesCompra`: campos `obraIds` y `pagoIds` (para las OC
      repartidas entre varias obras).

El dueño confirmó (29/10) que hizo el redeploy que agrupaba:

- [x] Hoja `Eliminados` (registro de borrados): el backend guarda la lista
      de todo lo borrado y nunca vuelve a escribir ni a devolver un registro
      que figure ahí, aunque lo mande una pestaña vieja. Ver "Fix
      definitivo: lo borrado volvía a aparecer" en el registro de abajo.
- [x] Hoja `CostosFijos` (grilla de Costos fijos en Pagos), columna
      `vinculoJSON` al final de `Pagos` (pago atado a un concepto/mes de
      costos fijos o a una quincena de jornales, o adelanto de sueldo con
      su trabajador y quincena) y columnas de firmas al final de
      `DatosEmpresa` (`firmaSolicitaNombre/Img`, `firmaApruebaNombre/Img`).

El dueño confirmó (03/11) que hizo el redeploy de:

- [x] `ordenesCompra`: columna `firmaTesoreria` y `DatosEmpresa`: columnas
      `firmaTesoreriaNombre` / `firmaTesoreriaImg`.

El dueño confirmó (03/11) que hizo también el redeploy de:

- [x] `trabajadores`: columna `configJSON` (tipo mensual/por día, valor
      por día y valores propios de la persona) y `DatosEmpresa`: columna
      `valoresJornalesJSON` (valores generales de jornales).

El dueño confirmó (30/12) que hizo el redeploy de:

- [x] `obras`: columna `impuestosRealJSON` (IIBB e impuesto a los débitos y
      créditos editados en la obra real) y `pagos`: columna
      `percepcionesJSON` (percepciones de IVA, IIBB y Ganancias de cada
      factura de compra). Ver "estado de resultados sin IVA" en el registro de abajo.
- [x] `DatosEmpresa`: columna `impuestosConfigJSON` (alícuota de Ganancias
      estimado e impuesto a los débitos y créditos de Resultados). Ver
      "Resultados y Resumen anual" en el registro de abajo.
- [x] `DatosEmpresa`: columna `saldosViernesJSON` (saldos al iniciar el día
      de "Pagos del viernes", por fecha, para que los vea todo el equipo). Ver
      "etapa 1 de la reunión con el dueño" en el registro de abajo.
- [x] `DatosEmpresa`: columnas `ingBrutos` e `inicioActividades` (salen en
      el presupuesto para el cliente y en el remito). Ver "etapa 2 de la
      reunión con el dueño" en el registro de abajo.

El dueño confirmó (30/12) que hizo también el redeploy de:

- [x] `pagos`: columna `facturaUrl` (link a la factura subida a Drive) y
      acciones nuevas en `doPost`: `savePdf` (guarda en Drive el PDF del
      presupuesto para el cliente o del remito) y `uploadFile` con `carpeta`
      (subcarpeta por obra, `carpetaDe_`). Ver "etapa 3 de la reunión con el
      dueño" en el registro de abajo.

**Pendiente de redeploy:** nada por ahora.

Al volver a desplegar, recordar
cambiar `SECRET` por la clave real (el repo tiene el placeholder) y hacer
Implementar → Administrar implementaciones → lápiz → Nueva versión (misma
URL).

Cuando se sume un cambio de backend nuevo, se anota acá como pendiente y
se agrupan varios antes de volver a desplegar (ver instrucciones al
principio de `backend-AppsScript.gs`).

## Registro de cambios (funcionalidad agregada vía Claude Code)

- **Sueldos, jornales por obra y horas extra.** Trabajadores tienen sueldo
  mensual (→ sueldo diario automático, según días hábiles del mes). Cada
  obra tiene un cuadro de jornales (debajo de "Resultado parcial de obra")
  para asignar trabajadores y tildar días trabajados/ausentes en un
  calendario semanal desde la fecha de inicio de la obra, más horas extra
  ($10.000 c/u). Se refleja en Jornales (grilla + resumen mensual con sueldo
  a cobrar) y en el costo real de Mano de obra de la obra — sin generar
  gastos ni movimientos de FIMA (el pago del sueldo se sigue gestionando
  aparte, como costo fijo).
- **Stock: orden, edición, categorías y stock mínimo.** Cada material tiene
  ahora categoría (texto libre) y stock mínimo. La tabla de Stock suma:
  filtro por categoría, orden (nombre A-Z/Z-A, stock actual mayor/menor a
  menor), edición manual de cualquier campo (incluido nombre y stock actual)
  vía un link "Editar" por fila, y una alerta ("Bajo stock" en la fila +
  contador arriba de la tabla) cuando el stock actual queda por debajo del
  mínimo cargado.
- **Presupuesto: dólar de referencia, cargas sociales y comisión reordenada.**
  - El "Subtotal presupuesto" ahora también se muestra en USD (según la
    cotización de referencia cargada), tanto en el presupuesto como en la
    card "Presupuesto → Facturación" de la obra.
  - Se sacó "931 x persona" de la tabla de roles de Mano de obra (y del
    combo de puesto de trabajador en Jornales) y se agregó "Cargas
    sociales ($)" — un monto único para toda la obra, no por día.
  - Nueva cascada de cálculo: Costos → +Beneficio → +Impuestos → Subtotal
    presupuesto → −Descuento (sobre este subtotal, sin IVA) → **Subtotal
    previo de comisiones** → +Comisión vendedor (% o monto fijo, nuevo
    selector) → **Presupuesto sin IVA** → +IVA → **Presupuesto con IVA**.
    La comisión se suma aparte y ya NO resta de "Ganancia neta a
    repartir" (que ahora es simplemente Beneficio − Descuento) — no le
    come nada a los socios (AL/JL/AQ), la termina pagando el cliente.
  - En la obra real, la comisión se puede editar puntualmente (otro % u
    otro monto que el presupuestado) con el link "Editar" en la fila
    "Comisión vendedor" de "Presupuestado vs. real" — no toca el
    presupuesto original ni lo ya facturado, solo el cálculo real de esa
    obra. Si el modo es monto fijo, se prorratea según el % efectivamente
    cobrado.
- **FIMA: subcategorías por fondo.** Al registrar un movimiento (ingreso o
  egreso) en cualquier fondo, se puede cargar una subcategoría de texto
  libre (con autocompletado de lo ya usado en ese fondo — para Impuestos
  sugiere IIBB e IVA). El fondo "Obras" es la excepción: en vez de
  subcategoría, se elige la obra (usa el campo `obraId` que ya existía).
  La tabla de Movimientos de FIMA suma filtros por Fondo y por
  Subcategoría (u Obra, según el fondo elegido), y la columna "Obra" pasó
  a llamarse "Subcategoría / Obra". Al elegir un fondo en el filtro,
  aparecen cards con el saldo (ingresos − egresos) de cada subcategoría
  usada en ese fondo (u obra, si el fondo es Obras), más una card "Sin
  categorizar" / "Sin obra asignada" para lo que quedó sin esa etiqueta —
  tocar una card aplica ese filtro. No necesitó cambios de backend (usa
  los mismos campos ya agregados).
- **Fix: no colgar la app con una fila de jornales con fecha inválida.**
  `addDays()`/`mondayOf()` tiraban un error si la fecha de entrada no era
  parseable, y como eso pasaba durante el render inicial, la pantalla de
  "Cargando datos…" quedaba trabada para siempre. Ahora devuelven la
  fecha de hoy como resguardo en vez de tirar el error.
- **Eliminar trabajador.** No existía forma de borrar un trabajador — solo
  "Quitar" de una obra puntual (que no lo borraba, solo lo desasignaba de
  esa obra, por eso parecía que "volvía a aparecer"). Ahora, al editar un
  trabajador en Jornales, hay un botón "Eliminar trabajador" que lo borra
  del todo: se saca de la lista de Jornales, de la asignación/horas extra
  de cualquier obra, y **también se borra todo su historial de días
  cargados** (trabajados/ausentes) en cualquier obra — esto puede bajar
  el costo real de Mano de obra de obras que ya tenían esos días
  contabilizados (decisión tomada a pedido: se prefirió borrar todo el
  historial en vez de conservarlo).
- **"Quitar" trabajador de una obra ahora también borra sus días de esa
  obra.** Antes solo lo sacaba de la tabla de asignados, pero los días ya
  marcados "trabajado" en esa obra puntual (y sus horas extra ahí)
  quedaban contando en el costo real. Ahora "Quitar" también limpia esos
  días (vuelven a "sin obra") y las horas extra, bajando el costo real de
  Mano de obra de esa obra. No toca otras obras ni el historial del
  trabajador en general — para eso está "Eliminar trabajador".
- **Fix: "Editar" sobre un cobro importado de Excel rompía en silencio.**
  Los cobros que traía un presupuesto importado desde Excel se guardaban
  sin un `id` interno — al tocar "Editar" sobre uno de esos cobros, la
  app no encontraba a cuál se refería y no pasaba nada (sin error
  visible). Se repara solo al abrir la app (a los cobros existentes se
  les asigna un id), y los que se importen de ahora en más ya vienen con
  id.
- **PDF de Orden de Compra: "Autorizó" → "Aprobación comercial".**
- **Fix importante: se perdían datos cuando dos personas usaban la app al
  mismo tiempo.** Este es el bug de fondo detrás de varios reportes
  ("se me borró un gasto", "se me borró la asignación de un trabajador en
  una obra", "se le borró una OC a un compañero"). Cuando dos personas
  guardaban cerca en el tiempo, el sistema de sincronización (basado en
  un número de revisión, `rev`) descartaba por completo los cambios de
  quien guardaba segundo y los reemplazaba con la versión de quien guardó
  primero — el comentario del código decía que evitaba "pisar y perder"
  cambios, pero en los hechos sí los perdía.
  - **Arreglo:** ahora, ante un conflicto de guardado, la app trae la
    versión más nueva del servidor y le vuelve a sumar lo que solo
    existía localmente (un gasto nuevo, una OC nueva, un trabajador
    recién asignado a una obra, un cobro registrado, horas extra
    cargadas, etc.) antes de reintentar guardar — hasta 5 reintentos. Si
    dos personas editaron exactamente el mismo registro al mismo tiempo,
    gana quien reintenta al final (caso raro), pero ya no se pierde un
    registro nuevo agregado por cualquiera de las dos.
  - Probado con 9 pruebas unitarias de la lógica de combinación y una
    prueba de extremo a extremo con un servidor de prueba que fuerza un
    conflicto real (releer, combinar y reintentar) — quedaron guardados
    los cambios de ambas partes en el servidor.
  - **Límite conocido:** esto combina las listas de registros (gastos,
    OC, trabajadores, jornales, obras, movimientos FIMA, asignaciones
    dentro de una obra). No reconcilia números agregados que se
    actualizan aparte de esas listas — el saldo de caja y de los fondos
    de FIMA todavía pueden quedar levemente desactualizados tras un
    conflicto resuelto, hasta el próximo movimiento que los toque. Si
    notás algún saldo que no cierra justo después de un conflicto, avisá.
- **Fix importante: marcar un día en la grilla principal de Jornales no se
  guardaba.** Auditoría completa a pedido del dueño ("revisá que todo lo
  que se carga quede bien en la base de datos"). Se verificaron uno por
  uno: (a) que cada campo del esquema del backend se lea y escriba en la
  columna correcta (todo bien ahí), y (b) que cada acción que cambia
  datos dispare el guardado (`renderAll()` → `scheduleSave()`). En (b) se
  encontró que `cycleDia` y `setDiaObra` — clickear un día o elegir la
  obra en la grilla semanal de arriba de Jornales, la pantalla principal
  de uso diario — solo refrescaban la pantalla (`renderJornales()`) pero
  nunca disparaban el guardado. El cambio se veía perfecto en pantalla
  pero se perdía apenas se recargaba la página o se sincronizaba con
  otro dispositivo. Corregido para que llamen a `renderAll()` como el
  resto de la app. Confirmado con un servidor de prueba que ahora sí
  dispara el guardado y el día queda persistido.
- **Fix: la grilla principal de Jornales mostraba una semana vieja por
  defecto.** El dueño reportó que al cargar presentismo en una obra
  (ej. 3 días de un trabajador) no los veía en verde en la grilla
  principal de Jornales, aunque sí en el cuadro de personal de abajo —
  parecía que se perdían datos, pero no era así: la semana que se
  mostraba por defecto (`CURRENT_WEEK`) estaba hardcodeada a una fecha
  fija (`'2026-07-27'`) que había quedado desactualizada, así que la
  grilla arrancaba mostrando fines de julio en vez de la semana real.
  Los datos estaban bien guardados, solo no eran visibles sin navegar
  manualmente hasta esa semana. Ahora `CURRENT_WEEK` se calcula en base
  a la fecha de hoy (`mondayOf(today())`) en vez de estar fijo.
- **Nuevo: resumen de obras trabajadas por trabajador.** En el historial
  mensual de Jornales (debajo de la grilla principal), cada fila de
  trabajador tiene ahora un link "Ver obras" que abre un detalle con
  las obras en las que trabajó ese mes y cuántos días en cada una.
- **Nuevo: fecha de pago en el detalle de proveedor.** En Pagos →
  Proveedores → detalle de un proveedor, la tabla de facturas ahora
  también muestra la columna "Fecha de pago" (antes solo se veía el
  estado, sin saber cuándo vencía cada pago pendiente) — "—" si todavía
  no tiene fecha asignada.
- **Fix importante: guardado silencioso ante cualquier error que no fuera
  "conflict".** Seguían llegando reportes de que se perdía información
  (una obra recién creada, un presupuesto) después de haber arreglado el
  bug de conflictos entre usuarios. Auditando `saveState()` de nuevo se
  encontró un agujero distinto: el sistema de reintentos que combina
  cambios locales con lo del servidor **solo se activaba si el backend
  respondía específicamente `"conflict"`**. Cualquier otro tipo de falla
  (un error transitorio de Google Sheets, un corte de red, o que el
  "lock" del backend tardara más de 20 segundos en liberarse porque
  varias personas guardaban casi a la vez) se registraba en la consola
  del navegador — que nadie mira — y se abandonaba para siempre en
  silencio, sin avisar y sin reintentar. Lo cargado se veía perfecto en
  pantalla pero nunca llegaba a la planilla, y se perdía apenas se
  recargaba la página. También se encontró que en el backend
  (`backend-AppsScript.gs`), la espera del lock (`lock.waitLock`) estaba
  fuera del bloque que atrapa errores — si esa espera se agotaba, el
  backend devolvía una respuesta rota (no el JSON esperado), lo que
  también caía en el mismo agujero silencioso del lado del frontend.
  - **Arreglo:** `saveState()` ahora reintenta (combinando cambios
    locales + del servidor, igual que ya hacía para conflictos) ante
    **cualquier** error, no solo "conflict". Si después de varios
    intentos sigue sin poder guardar, la app nunca descarta lo cargado —
    muestra un aviso fijo en pantalla ("no cierres esta pestaña") y
    sigue reintentando solo en segundo plano cada 20 segundos hasta que
    se pueda. En el backend, la espera del lock ahora está dentro de un
    bloque que atrapa errores y devuelve una respuesta prolija
    (`lock_timeout`) en vez de romperse sin formato.
  - De paso se corrigió que cada reintento, al volver a pintar la
    pantalla, disparaba también su propio guardado en paralelo
    (`renderAll()` reprograma un guardado nuevo) — generaba cadenas de
    reintentos superpuestas justo cuando el problema ya era contención
    del backend. Ahora ese repintado interno no dispara guardados
    adicionales.
  - Probado con un servidor de prueba que simula fallas persistentes
    (más fallas que reintentos disponibles): se confirmó que el dato
    cargado sigue visible en pantalla sin perderse, que aparece el
    aviso, que no se generan guardados duplicados en paralelo, y que al
    recuperarse el backend el reintento en segundo plano termina
    guardando todo lo pendiente.
  - **Requiere redeploy del backend** (ver checklist arriba) — hasta que
    se haga, el arreglo del lado del backend (`lock_timeout` prolijo) no
    está activo, aunque el arreglo del frontend (reintentar ante
    cualquier error) ya ayuda por sí solo.
- **Nuevo: la app ahora se actualiza sola en segundo plano.** El dueño
  reportó que, entre dos personas usando la app a la vez, una veía datos
  que a la otra "se le borraban" (movimientos, un trabajador recién
  agregado). La causa: la app solo pedía los datos del servidor **una
  vez, al entrar** — de ahí en más una pestaña abierta nunca se enteraba
  de lo que cargaban otras personas hasta que alguien la recargaba a
  mano. No era que se borrara nada: la pantalla de quien tenía la
  pestaña abierta hacía rato quedaba "congelada" en la foto del momento
  en que había entrado.
  - **Arreglo:** ahora, mientras la app está abierta, cada 60 segundos
    (y también al volver a esa pestaña después de estar en otra, vía
    `visibilitychange`/`focus`) se trae lo último del servidor y se
    combina con lo local usando el mismo sistema de "traer y combinar"
    que ya existía para conflictos de guardado — así nunca se pisa algo
    que se esté cargando en pantalla en ese momento, y todos los
    dispositivos convergen solos. Si hay un modal abierto (alguien
    completando un formulario), el refresco se salta por completo hasta
    que se cierra, para no interrumpir una edición en curso.
  - Probado con un servidor de prueba: (a) un alta hecha "directo en el
    servidor" (simulando otro dispositivo) no aparece en una pestaña
    vieja hasta que se refresca, y después sí; (b) un refresco no pisa
    un registro cargado localmente y todavía sin guardar; (c) con un
    modal abierto el refresco no hace nada, y uno posterior (ya cerrado
    el modal) sí trae lo nuevo.
  - De paso se confirmó que "cargar un trabajador y no aparecerle a
    otra persona" era este mismo problema (el alta se guarda bien — se
    revisó `submitTrabajador` y no tiene ningún bug — solo no se veía
    reflejada todavía en la pantalla de quien no había recargado).
- **Nuevo: editar y eliminar un movimiento de FIMA.** No existía forma de
  borrar ni de corregir un movimiento ya cargado en FIMA (ni el título ni
  el monto) — el dueño probó borrarlo directo en la planilla y tampoco
  funcionó, porque la app reescribe la hoja entera en cada guardado (así
  que cualquier borrado manual ahí se pisa solo). Ahora cada fila de la
  tabla de Movimientos tiene "Editar" (para corregir concepto y monto) y
  "Eliminar".
  - Al eliminar o editar el monto, se ajusta el saldo del fondo
    correspondiente. Si el movimiento era un egreso cargado directo desde
    "Registrar movimiento" (que también generó su propio gasto en Pagos,
    y no una cuota parcial de una factura que ya existía de antes), ese
    gasto vinculado se actualiza o se borra junto con el movimiento, para
    no dejarlo desincronizado o huérfano.
  - Los movimientos de FIMA no tienen `id` propio (se identifican por
    contenido, ver `unionPorContenido`) — Editar/Eliminar apuntan a la
    posición del movimiento dentro de `state.movimientosFima`, no a la
    lista filtrada/ordenada que se ve en pantalla, así apuntan siempre al
    registro correcto aunque haya dos movimientos con el mismo contenido.
  - Probado en un entorno aislado: ingreso con edición de monto y
    eliminación posterior (saldo del fondo queda en $0 al final); egreso
    que genera un gasto propio, edición de monto (se refleja en el gasto
    vinculado también) y eliminación (borra el movimiento y el gasto
    vinculado, devuelve el saldo al fondo).
- **Fix crítico: un borrado podía "resucitar" solo.** El dueño reportó que
  borraba movimientos de FIMA y volvían a aparecer. La causa era de fondo,
  no específica de FIMA: el sistema de "traer y combinar" (usado tanto al
  reintentar un guardado con conflicto como en el auto-refresco) arma el
  resultado tomando **la lista del servidor como base** y sumándole lo que
  solo existe en lo local — pero un borrado hace que un registro exista
  *solo en el servidor* (porque local ya no lo tiene), exactamente la
  misma forma que algo "nuevo, todavía sin guardar". El sistema no podía
  distinguir "esto lo acabo de borrar" de "esto todavía no llegué a
  cargarlo del otro lado" — y en el primer caso, el merge lo traía de
  vuelta. Esto afectaba **cualquier borrado** en la app (trabajador,
  gasto, obra, movimiento de FIMA), no solo a FIMA — probablemente detrás
  de varios reportes previos de "esto se borra y después vuelve".
  - **Arreglo:** cada `eliminar`/`quitar` ahora registra en memoria (dura
    lo que dura la pestaña) qué se borró — el id para las colecciones con
    id (trabajadores, pagos, órdenes de compra, obras, stock,
    movimientos de stock, jornales) o la firma completa del contenido
    para movimientos de FIMA (que no tienen id propio). El merge, antes
    de tomar la lista del servidor como base, saca de ahí cualquier cosa
    marcada como borrada — así nunca la resucita, la haya guardado ya el
    servidor o no. También se aplicó a "editar un movimiento de FIMA"
    (que, al no tener id, para el sistema de merge es como borrar el
    contenido viejo y agregar uno nuevo — sin la marca, un conflicto en
    el medio podía dejar duplicada la versión vieja y la editada).
  - **Bug relacionado, encontrado en el camino:** el auto-refresco (el
    de cada 60s / al volver a la pestaña, agregado el mismo día) tenía
    un atajo — "si el número de revisión no cambió, no hago nada" — para
    no repintar la pantalla sin necesidad. Pero ese chequeo se hacía
    *después* de que `loadState()` ya había sobreescrito todo `state`
    con la copia cruda del servidor, así que cuando la revisión no había
    cambiado (que es justo lo más común: pasa cada vez que hay un
    cambio local recién hecho que todavía no se guardó), la función se
    cortaba ahí sin llegar a combinar nada — dejando la copia cruda del
    servidor pisando cualquier cambio local sin guardar (no solo un
    borrado: también una alta o edición reciente). Se sacó ese atajo —
    ahora siempre combina.
  - Probado con un servidor de prueba forzando conflictos y también
    llamando al refresco automático a mano en el medio de un borrado:
    eliminar un trabajador, un gasto con pago real (que también borra su
    movimiento de FIMA vinculado) y un movimiento de FIMA sobreviven los
    tres a un conflicto de guardado forzado y al auto-refresco — ninguno
    volvió a aparecer ni en pantalla ni en el servidor al final.
  - **Alcance de este arreglo:** cubre las colecciones "planas" del
    estado (arriba). Quedan afuera, con el mismo tipo de riesgo teórico
    pero mucho menos frecuentes: quitar a un trabajador de una obra
    puntual (la asignación dentro de `jornalesConfig`) y quitar un
    documento de una obra — esos se combinan de forma anidada por obra
    y no se les agregó todavía la misma marca de "borrado". Si notás que
    alguno de esos dos vuelve a aparecer, avisá para extender el
    arreglo ahí también.
- **Nuevo: editar una orden de compra ya autorizada o comprada.** El link
  "Editar" en Órdenes de compra solo aparecía con la OC en estado
  Pendiente — el mecanismo para editar ya andaba para cualquier estado
  (`submitOrdenCompra` no chequea el estado), solo faltaba mostrar el
  link. Ahora también aparece en Autorizada y Comprada.
  - Al editar una OC ya marcada como Comprada (que generó su propio pago
    real en Pagos y sumó su monto al costo real de la obra en el momento
    de confirmarla), el monto nuevo se refleja también en ese pago
    vinculado y en el costo real de la obra — restando lo que se había
    sumado antes y sumando lo nuevo, para no quedar desincronizado ni
    duplicar el ajuste. Si además se cambia la obra o categoría de
    destino, el ajuste se revierte de la obra/categoría vieja y se aplica
    en la nueva.
  - **Ojo con un detalle no obvio:** el monto que había quedado sumado al
    costo real de la obra no es el monto *estimado* de la OC (que nunca
    se actualiza al marcarla comprada) sino el monto *final* que se cargó
    en el pago al confirmar la compra — pueden ser distintos (el de
    "Marcar como comprada" se escribe a mano, no se recalcula de los
    ítems). El ajuste usa ese monto final del pago para revertir, no el
    estimado de la OC — si hubiera usado el estimado, el costo real de la
    obra habría quedado mal.
  - Probado en un entorno aislado: crear OC → autorizar → marcar
    comprada por $12.000 (el costo real de la obra sube a $12.000) →
    editar la OC subiendo el monto a $15.000 → el pago vinculado y el
    costo real de la obra quedan en $15.000 (no en $17.000, que hubiera
    sido el resultado de restar mal el estimado en vez del monto real).
- **Fix crítico: el auto-refresco podía pisar una edición recién hecha
  (asignar una fecha de pago, marcar una compra como pagada).** Efecto
  colateral del fix anterior ("un borrado podía resucitar solo"): para
  arreglar eso hubo que sacarle al auto-refresco un atajo que se saltaba
  la combinación cuando la revisión no había cambiado. Pero sacar ese
  atajo tuvo una consecuencia no vista en su momento: el auto-refresco
  (cada 60s, o al volver a la pestaña) pasó a combinar **siempre**,
  incluso en el momento exacto en que hay una edición local recién hecha
  todavía sin guardar (el debounce de guardado espera ~900ms). Y el
  sistema de combinación, para un registro que ya existe en las dos
  listas (mismo pago, misma orden), siempre elige la versión del
  servidor — que en ese momento todavía no tiene el cambio recién hecho.
  Antes del fix del borrado, esto pasaba poco (el atajo lo evitaba la
  mayoría de las veces); después, pasaba cada vez que el auto-refresco
  corría en ese margen de menos de un segundo — mucho más frecuente de
  lo que parece si alguien cambia de pestaña justo después de guardar
  algo (dispara el refresco por `focus`).
  - **Arreglo:** se agregó una marca (`hayGuardadoPendiente`) que queda
    en `true` desde que se programa un guardado hasta que se confirma
    guardado con éxito. El auto-refresco ahora se salta por completo
    (ni siquiera pide datos al servidor) mientras esa marca esté en
    `true` — así nunca compite con una edición propia todavía sin
    confirmar. Apenas termina el guardado, el siguiente refresco (como
    mucho 60 segundos después) sigue trayendo tranquilo los cambios de
    los demás.
  - Probado con un servidor de prueba: asignar una fecha de pago a un
    gasto y, en el medio de la espera del guardado (antes de que
    termine), forzar un refresco automático a mano — la fecha asignada
    sigue en pantalla y termina guardada bien en el servidor. Un
    refresco posterior, ya sin nada pendiente, sigue trayendo cambios
    de otros dispositivos con normalidad. Se reconfirmó además que el
    fix del borrado (registro anterior) sigue funcionando junto con
    este cambio.
- **Nuevo: cargar una orden de compra en dólares.** La "Cotización USD"
  de la OC era solo un dato informativo que se imprimía en el PDF — no
  convertía nada, así que si el proveedor cotizaba en USD había que
  convertir a mano antes de tipear los precios unitarios.
  - Ahora la OC tiene un selector "Moneda de los ítems" (Pesos / Dólares,
    Pesos por defecto — las OC existentes no cambian). Si se elige
    Dólares, los precios unitarios de los ítems se cargan en USD, la
    "Cotización USD" pasa a ser obligatoria (antes era opcional — no se
    puede guardar sin ella), y el resumen del formulario muestra el
    subtotal en USD y su equivalente en pesos.
  - El monto final de la orden — el que se usa para todo lo demás
    (autorizar, IVA, costo real de la obra) — **siempre queda en pesos**:
    subtotal en USD × cotización cargada, más IVA si aplica. El pago real
    (al marcarla como comprada) sigue siendo 100% en pesos como ya era,
    sin ningún cambio ahí — el campo "Monto final" se sigue prellenando
    ya convertido a pesos.
  - El PDF de la orden (imprimirOrden) muestra los precios unitarios y el
    subtotal en dólares cuando corresponde, más el total en pesos y la
    cotización usada, para que quede clara la conversión.
  - Probado en un entorno aislado: intentar guardar en USD sin cotización
    (bloquea con aviso), cargar con cotización y confirmar el monto en
    pesos calculado bien (con y sin IVA), reabrir para editar y verificar
    que moneda/cotización/etiquetas se repueblan bien, imprimir y
    confirmar que el PDF muestra los montos en USD y en pesos, marcar
    como comprada y confirmar que el monto final prellenado ya viene
    convertido a pesos, y que una OC común en pesos sigue funcionando
    exactamente igual que antes.
  - **Requiere redeploy del backend** (`ordenesCompra.moneda`, ver
    checklist arriba) — el campo se agregó al final del esquema (no
    corre las columnas existentes), así que mientras no se despliegue,
    el monto en pesos ya calculado se guarda y persiste bien, pero la
    distinción "esta OC se cargó en dólares" se pierde al recargar la
    página (vuelve a leerse como si fuera en pesos).
- **Fix: la carga inicial no reintentaba.** El dueño reportó "a veces
  actualizo la página y no aparece información, al volver a actualizar
  ahí aparece todo". La causa: la carga de datos al abrir/recargar la
  app (`loadState()` en `bootstrap()`) no tenía ningún reintento — si el
  primer pedido al backend fallaba por algo transitorio (arranque en
  frío de Apps Script, un hipo de red), la app se quedaba con el estado
  vacío por defecto y lo mostraba tal cual, sin avisar. Apretar
  "Actualizar" de nuevo disparaba una carga nueva que esta vez sí salía
  bien — de ahí la sensación de que "a veces sí, a veces no".
  - **Arreglo:** la carga inicial ahora reintenta sola, con una pausa
    que va creciendo (1,5s, 3s, hasta un máximo de 8s entre intentos),
    hasta lograrlo — no se rinde nunca (sin datos la app no sirve para
    nada, así que reintentar indefinidamente es lo correcto acá, a
    diferencia de un guardado donde si se sigue fallando hay que avisar
    y no perder lo cargado). Mientras reintenta, el cartel de "Cargando
    datos…" se queda en pantalla y cambia a "No se pudo conectar con la
    base de datos, reintentando… (intento N)" en vez de sacarse y
    mostrar la app vacía como si no hubiera datos.
  - Probado con un servidor de prueba que simula que las primeras 2
    cargas fallan (como un arranque en frío) y la 3ra sale bien: el
    cartel de carga se queda visible con el mensaje de reintento durante
    las fallas, y una vez que logra cargar, se saca solo y la app
    termina mostrando los datos reales (no una pantalla vacía). Una
    carga normal, sin fallas, sigue siendo instantánea — no se le agregó
    ninguna demora de por sí.
- **Fix importante: una edición podía perderse si su guardado chocaba con
  un conflicto AJENO y sin relación.** El dueño reportó "registraron
  asistencia en una obra y se borró". Investigado con una prueba
  controlada: se confirmó que marcar un día como trabajado en el cuadro
  de jornales de una obra se perdía en silencio si, en el momento de
  guardar, el guardado chocaba con CUALQUIER conflicto (de cualquier
  otro registro, de cualquier otra persona) — no hacía falta que nadie
  más hubiera tocado esa fila de jornales en particular.
  - **Causa de fondo:** el sistema de "combinar tras un conflicto"
    (compartido por el reintento de guardado y el auto-refresco) resolvía
    todo registro que ya existiera en las dos listas (local y servidor)
    siempre a favor del servidor — una regla pensada para no pisar la
    edición de otra persona al mismo registro. Pero como esa regla no
    distinguía "otra persona editó esto" de "yo edité esto y el conflicto
    fue por otra cosa", cualquier edición propia a un registro que ya
    existía se perdía apenas el guardado chocaba por cualquier motivo. Al
    auditar a fondo se encontró que esto no era exclusivo de jornales:
    aplicaba a **cualquier edición sobre un registro ya existente** en
    pagos, órdenes de compra, proveedores, stock, trabajadores, cobros de
    una obra (`ingresosList`) y varios campos de nivel superior de la obra
    (estado, costo real, código/cliente/encargado/fecha, presupuesto,
    facturación, "sin cobros pendientes") — este último grupo ni siquiera
    estaba identificado como riesgo en los registros anteriores de este
    archivo.
  - **Arreglo:** se agregó un registro de "esto lo edité yo" (separado del
    ya existente registro de "esto lo borré yo"), que vive mientras dura
    la pestaña. Cada acción que edita un registro existente (asignar
    fecha de pago, marcar un día de jornales, editar una orden de compra,
    iniciar una obra, registrar un gasto que suma al costo real, etc.)
    anota qué tocó. Al combinar tras un conflicto: si ESTA pestaña editó
    ese registro (o, en jornales, ese día puntual; o, en la obra, ese
    campo puntual) desde el último sync, gana la versión local; si no lo
    tocamos, se sigue respetando la del servidor tal cual — para no pisar
    una edición ajena a algo que ni nos importaba en ese momento, aunque
    tuviéramos en memoria una copia vieja de ese registro. En jornales,
    el día se resuelve celda por celda (no fila entera) para no
    resucitar por error un día que el usuario, en el medio del conflicto,
    justo acababa de limpiar a propósito (un click legítimo, no un día
    "sin tocar").
  - **Ojo con un detalle no obvio (y por qué la primera idea se
    descartó):** la solución más simple —"ante un conflicto, mi versión
    local siempre gana"— se evaluó y se rechazó: haría que un registro
    que otra persona edita en el servidor, y que esta pestaña ni tocó
    (pero tenía en memoria una copia vieja, simplemente por tenerla
    cargada en pantalla), se pisara solo porque un conflicto ocurrió por
    cualquier otro motivo — exactamente el mismo tipo de pérdida de datos
    que se estaba arreglando, solo que en la dirección opuesta. Por eso
    el arreglo final es puntual (por registro, por día de jornal, por
    campo de obra editado), no una regla general de "local gana".
  - Probado: (a) se repitió la prueba original que reproducía el bug
    reportado (marcar dos días de jornales en una obra, forzando un
    conflicto ajeno entre medio) — ahora los dos días sobreviven; (b)
    prueba específica para el caso que motivó descartar "local siempre
    gana": un cambio hecho por "otra persona" directo en el servidor, que
    esta pestaña nunca tocó, se sigue trayendo bien tras un conflicto
    (no se pisa con la copia vieja en memoria); (c) un pago con fecha de
    pago recién asignada, el estado de una obra recién iniciada y el
    costo real de una obra tras registrar un gasto sobreviven un
    conflicto de guardado genuino (no solo la carrera de auto-refresco ya
    cubierta antes); (d) los 16 tests de regresión existentes (tombstones,
    confiabilidad de guardado, auto-refresco, conflictos, FIMA, órdenes de
    compra en dólares, presupuesto, eliminar trabajador, etc.) se
    volvieron a correr contra el código nuevo y siguen pasando.
  - **Alcance / lo que queda igual que antes:** esto no toca el caso ya
    documentado y aceptado como poco frecuente de "dos personas editando
    el EXACTO mismo campo del EXACTO mismo registro al mismo tiempo"
    (ahí sigue ganando quien reintenta al final). Tampoco cierra los dos
    gaps de "borrado sin marca" que ya estaban anotados como pendientes
    en el registro anterior (quitar un documento de una obra, y quitar la
    asignación de un trabajador a una obra vía `jornalesConfig.asignados`
    — estos son casos de "borrado que puede resucitar", no de "edición
    que se pierde", y quedan afuera de este arreglo puntual). Si notás
    que alguno de estos dos casos vuelve a pasar, avisá para extenderlo.
- **Fix crítico: el costo real de una obra (Materiales, sobre todo) podía
  quedar mal calculado, incluso en negativo.** El dueño reportó una obra
  con "Materiales" en `-$4.582.792` en Presupuestado vs. real, a pesar de
  que los gastos cargados en la tabla eran todos positivos y correctos.
  - **Causa de fondo:** `real` (el costo real de la obra: materiales, mano
    de obra, logística, estadía, otros) **no se calculaba solo** — era un
    contador que se sumaba y restaba a mano en 7 lugares distintos del
    código (registrar/editar/eliminar un gasto, marcar una orden de compra
    como comprada, editar una OC ya comprada, consumir stock). Cualquier
    bug histórico en cualquiera de esos puntos — incluidos varios que ya
    arreglamos este mismo día (conflictos de guardado, borrados que
    resucitaban, el auto-refresco pisando una edición) — podía haber
    restado de más en algún momento, y como nada volvía a calcularlo desde
    cero, el error quedaba pegado ahí para siempre. Es lo opuesto a
    "Ingresos (cobrado)", que nunca tiene este problema porque se
    recalcula entero desde la lista de cobros cada vez, en vez de
    mantenerse como contador.
  - **Arreglo:** `real` ahora se calcula siempre desde el origen real de la
    plata (`recomputeObraReal()`) — la suma de los gastos de la obra
    (`pagos` con `tipo:'obra'`) más el consumo de stock de esa obra
    (`stockMovimientos` tipo `consumo`, que no genera un gasto propio) — en
    vez de mantenerse a mano. Se recalcula después de cualquier alta,
    edición o baja que toque esas listas, y también después de combinar
    tras un conflicto de guardado (reemplazando el seguimiento por campo
    que se le había agregado a `real` en el arreglo anterior — dejó de
    hacer falta, porque ya no es un valor que haya que elegir entre la
    versión local o la del servidor). Al editar una orden de compra ya
    comprada y cambiarla de obra o categoría, el pago vinculado ahora
    también actualiza su `obraId`/`categoria` (antes se quedaban con el
    valor viejo, silenciosamente, porque `real` se ajustaba a mano y
    "tapaba" el hecho de que el pago había quedado desincronizado).
  - **Reparación automática al abrir la app:** además de prevenir el
    problema hacia adelante, `bootstrap()` ahora recalcula el `real` de
    todas las obras una vez al cargar (`repararRealObras()`, mismo patrón
    que ya existía para fechas corruptas, pagos programados vencidos y
    jornales viejos) y, si corrige algo, lo guarda enseguida — así la obra
    reportada (y cualquier otra con el mismo problema) se corrige sola en
    cuanto alguien abra la app con esta versión, sin tocar la planilla a
    mano.
  - Probado en un entorno aislado: (a) una obra sembrada con
    `real.materiaPrima` corrompido en negativo, pero con gastos reales
    positivos y correctos, se autocorrige al abrir la app y esa
    corrección queda guardada en el servidor (no solo visible en
    pantalla); (b) un flujo normal — registrar un gasto, consumir stock,
    editar el monto del gasto, eliminar el consumo de stock — deja
    `real.materiaPrima` exactamente igual a la suma vigente en cada paso;
    (c) marcar una orden de compra como comprada suma bien al real de la
    obra, y editarla después para moverla a OTRA obra resta de la vieja y
    suma a la nueva correctamente, actualizando también el pago
    vinculado; (d) los 22 tests de regresión existentes (incluidos los de
    conflictos y el de editar una OC comprada) se volvieron a correr y
    siguen pasando.
- **Fix crítico: dos bugs detrás de que "se pierdan" movimientos —
  reportado puntualmente con un ingreso a un fondo FIMA.** Investigando a
  fondo el reporte se encontraron dos causas distintas, ninguna cubierta
  por los arreglos anteriores de conflictos/auto-refresco:
  - **1) Dos sincronizaciones podían correr al mismo tiempo y pisarse.**
    Tanto reintentar un guardado como el auto-refresco (cada 60s, o al
    volver a la pestaña vía `visibilitychange`/`focus`) traen el estado
    del servidor y lo combinan con lo local, reescribiendo `state` de
    punta a punta — pero nada impedía que dos de estas operaciones
    corrieran superpuestas (ej. un guardado reintentando —por un
    `lock_timeout` del backend, algo que ya sabemos que pasa— justo
    cuando el usuario carga otro movimiento y dispara un segundo
    guardado en paralelo; o `visibilitychange` y `focus` disparando el
    auto-refresco dos veces casi juntos al volver a la pestaña). Cuando
    dos llegaban a cruzarse, había una ventana de milisegundos en la que
    un registro recién cargado quedaba en una copia intermedia que la
    otra sincronización descartaba sin que nada lo volviera a traer — se
    perdía en silencio y nunca llegaba a guardarse. No hacía falta que
    dos personas estuvieran usando la app a la vez, aunque con varios
    dispositivos guardando y sincronizando en simultáneo (como es el caso
    acá) la ventana para que esto pase es bastante más frecuente.
    **Arreglo:** se agregó una cola (`conSyncExclusivo`) — un guardado (con
    sus reintentos) y un auto-refresco ahora se turnan, nunca corren dos
    a la vez.
  - **2) Los movimientos de FIMA eran la única lista de toda la app sin
    `id` propio** — se identificaban por su contenido completo
    (`JSON.stringify`). Esto tenía dos problemas: el orden de campos con
    el que se arma un movimiento nuevo en el navegador no coincidía con
    el orden en que el backend lo devuelve, así que un movimiento ya
    guardado podía duplicarse en la siguiente sincronización; y, más
    grave, si dos movimientos tenían exactamente el mismo contenido (ej.
    dos aportes iguales el mismo día al mismo fondo), borrar o editar
    **uno de los dos** hacía que la próxima sincronización no pudiera
    distinguirlos y terminara perdiendo **los dos**. **Arreglo:** cada
    movimiento de FIMA ahora tiene un `id` propio (como el resto de la
    app) y se combina con el mismo mecanismo robusto (`unionPorId`) que
    ya usan pagos, obras, trabajadores, etc., en vez de compararse por
    contenido. A los movimientos ya cargados sin `id` se les asigna uno
    solo al abrir la app (mismo patrón que ya se usó para los cobros
    importados de Excel). **Requiere redeploy del backend** (columna
    `id` en `MovimientosFima`, ver checklist arriba) para que el `id`
    quede persistido entre recargas — mientras tanto ya corta el
    problema de fondo dentro de cada sesión, que es cuando ocurren la
    gran mayoría de estas sincronizaciones.
  - Probado: (a) simulación directa de la carrera del punto 1 (dos
    refrescos superpuestos con una carga de por medio) — sin la cola el
    ingreso se pierde de forma reproducible; con la cola sobrevive
    siempre; (b) simulación directa de la colisión del punto 2 — dos
    movimientos idénticos, borrar uno con el sistema viejo (contenido)
    borraba los dos; con el sistema nuevo (id) sobrevive exactamente el
    que no se tocó; (c) prueba en un entorno aislado (navegador real):
    alta, edición y borrado de movimientos de FIMA, incluidos dos
    movimientos de contenido idéntico, confirmando ids únicos y que
    `eliminadosLocalmente`/`editadosLocalmente` registran el id
    correcto en cada caso.
- **Nuevo: descargar Pagos y Cobranzas en PDF.** Mismo mecanismo que ya
  existía para las órdenes de compra (`imprimirOrden` — abre una ventana
  con el logo/datos de la empresa y dispara la impresión del navegador,
  para guardar como PDF). Se extrajo ese mecanismo a helpers compartidos
  (`printCss`, `printHeaderHtml`, `abrirVentanaImpresion`) para no
  duplicar el armado de la ventana en cada uno.
  - Pagos → botón "Descargar PDF" que exporta la tabla tal cual está
    filtrada en pantalla (por tipo y categoría), con los mismos datos que
    se ven (destino, concepto, Nº OC, proveedor, monto, saldo, fecha de
    pago, estado) más el total. No aparece en las pestañas de "Ingresos a
    FIMA" ni "Proveedores" (tienen otro formato de tabla).
  - Resultados → botón "Descargar PDF" junto a "Ingresos del mes" que
    exporta los cobros de todas las obras del mes elegido, con el total.
- **Nuevo: sueldos — desglose quincenal y descuento fijo por ausencia.**
  El sueldo se sigue cargando mensual, pero el pago es quincenal (1ª
  quincena por transferencia, 2ª en efectivo) — el historial mensual de
  Jornales ahora muestra el monto de cada quincena por separado, además
  del total. Cada quincena parte de la mitad del sueldo mensual y le
  resta el descuento de las ausencias que cayeron en esa quincena
  puntual (día 1-15 o 16-fin de mes), más las horas extra atribuidas a
  esa quincena (mismo criterio que ya se usaba para el mes: la fecha de
  inicio de la obra). Una quincena nunca queda por debajo de $0 ni le
  pasa el excedente a la otra.
  - Además, el descuento por día ausente pasó a ser un monto fijo
    ($100.000) para cualquier persona, en vez de proporcional al sueldo
    diario de cada quien (que es como funcionaba antes).
  - Esto sigue siendo solo el cálculo/desglose a mostrar — como ya estaba
    documentado, el pago del sueldo no genera gasto ni movimiento de
    FIMA (se gestiona aparte, como costo fijo).
- **Nuevo: decimales en los montos de las órdenes de compra.** Los
  precios unitarios y subtotales de las OC ahora se muestran con 2
  decimales (formulario, listado y PDF) en vez de redondeados al peso —
  útil para materiales con precio con centavos. Se agregó un formato
  aparte (`fmtDec`/`fmtUsdDec`) usado solo en las OC, sin tocar el
  formato del resto de la app (pagos, dashboard, etc.), que sigue
  mostrando montos redondeados como siempre. Internamente los montos
  nunca se truncaban — esto era solo una cuestión de cómo se mostraban.
- **Nuevo: OC con varias obras y reparto de materiales al comprar.** Una
  orden de compra de tipo "Gasto de obra" ahora puede apuntar a más de
  una obra (checkboxes en vez del selector único de antes — si se elige
  una sola, todo funciona exactamente igual que antes). Recién al
  marcarla como "comprada" aparece un selector de obra por cada material
  de la orden (obligatorio elegir una), porque es ahí donde se sabe con
  certeza qué se terminó comprando para cada una.
  - Al confirmar la compra con varias obras elegidas: se genera **un pago
    por obra** (no uno solo), con el monto final repartido
    proporcionalmente según el subtotal de los materiales de cada una
    (mismo criterio de prorrateo que ya usaba la app para las OC de
    stock) — y el costo real de cada obra se recalcula con lo que le
    corresponde.
  - Si después se edita la OC (por ejemplo para corregir el monto final),
    el ajuste se reparte proporcionalmente entre las obras ya asignadas
    — no se vuelve a preguntar qué material va a cuál (a pedido del
    dueño, para no complicar el caso normal de "corregir un monto"). Por
    eso, una vez comprada y repartida entre varias obras, el conjunto de
    obras y la asignación por material quedan fijos — el selector de
    obras aparece bloqueado al editarla, y agregar un material nuevo sin
    obra ya asignada bloquea el guardado (hay que cargar una orden nueva
    para eso). Tampoco se puede convertir una OC ya comprada de una sola
    obra a varias, ni cambiar a cuáles obras apunta una ya repartida —
    en esos casos conviene cargar una orden nueva.
  - El PDF de la orden muestra todas las obras destino, y la tabla de
    materiales suma una columna "Obra" cuando son varias.
  - Al eliminar una obra que es una de varias en una OC repartida, solo
    se desvincula la porción de esa obra puntual (se saca de la lista de
    obras de la OC y se limpia el `obraId` de sus materiales) — el resto
    de la orden y de las otras obras queda intacto, mismo criterio que ya
    existía para una OC de una sola obra.
  - Probado en un entorno aislado (navegador real): crear una OC para dos
    obras con un material para cada una, autorizar, marcar como comprada
    asignando cada material a su obra — se generan los dos pagos con el
    monto exacto de cada material y el costo real de cada obra sube lo
    que corresponde; editar después el precio de un material (subiéndolo)
    y confirmar que el ajuste se reparte proporcionalmente entre los dos
    pagos y los dos costos reales, sin volver a preguntar la asignación;
    confirmar que el selector de obras queda bloqueado al reabrir para
    editar.
  - **Requiere redeploy del backend** (`ordenesCompra.obraIds` y
    `.pagoIds`, ver checklist arriba) — mientras tanto, el reparto en sí
    y los pagos por obra quedan bien calculados y guardados (usan
    columnas que ya existían), pero la lista de a qué obras apunta la OC
    se pierde al recargar la página.
- **Nuevo: Planilla de Pagos por obra.** Recrea la última hoja que se
  usaba en Excel — un resumen imprimible con las compras/pagos pendientes
  de gestionar para esa obra en particular, para pasárselo a otra persona
  del equipo. Se arma sola con los datos ya cargados de la obra (no se
  carga nada a mano) y aparece como la última sección del detalle de cada
  obra, con un botón "Descargar PDF" (mismo mecanismo que ya usan
  OC/Pagos/Cobranzas).
  - **Impuestos:** IVA de la obra (débito de sus cobros menos crédito de
    sus gastos con IVA — mismo criterio que el Reporte de IVA general,
    pero acumulado de toda la obra en vez de por mes) e IIBB (sobre lo
    cobrado sin IVA, a la tasa de IIBB que se eligió en el presupuesto de
    esa obra puntual — no una tasa fija, para no pagar de más o de menos
    si alguna obra quedó con otra provincia).
  - **Materiales a reponer:** el stock que se consumió para esta obra
    (no lo que ya se compró directo para la obra — eso se paga por el
    circuito normal de Pagos/OC), con cantidad y costo por material.
  - **Combustible:** mismo cálculo que ya se veía en la card
    "Combustible" de la obra.
  - **Comisiones:** comisión del vendedor + el reparto de la ganancia
    neta entre los dos socios configurados en el presupuesto y AQ (la
    empresa, se queda con el resto) — se sacó ese cálculo a una función
    compartida (`obraDistribucionGanancia`) para no tener la fórmula
    duplicada con la que ya usaba "Presupuestado vs. real".
  - **Total pagos / Cobrado / Diferencia:** el total es la suma de lo de
    arriba (no de todos los costos de la obra, es específicamente lo que
    hay que gestionar aparte), y la diferencia contra lo cobrado es la
    plata que queda para ayudar a pagar los jornales.
  - Incluye las mismas notas fijas de la planilla vieja (poner el IVA en
    FIMA para pagar a 60 días, consultar Ingresos Brutos, conseguir el
    mejor precio, transferir a Edenred, que la ganancia de AQ va al fondo
    FIMA, que la diferencia se usa para los jornales).
  - Probado en un entorno aislado con una obra con cobros, un gasto con
    IVA, un gasto de combustible y stock consumido: los montos de IVA,
    IIBB, materiales a reponer, combustible y el reparto de comisiones
    coinciden exactamente con el cálculo esperado a mano; la sección
    aparece al final del detalle de la obra (después de "Presupuestado
    vs. real — detalle") y el PDF se genera sin errores.
- **Fix importante: cargar la fecha de pago al registrar un gasto no lo
  dejaba "Programado" — se quedaba "Pendiente" para siempre.** Había dos
  caminos para poner una fecha de pago a un gasto, que a simple vista se
  ven iguales pero hacían cosas distintas: "Registrar pago →" (sobre un
  gasto ya cargado) sí generaba un compromiso real que madura solo
  cuando llega la fecha (`reconciliarPagosProgramados`, corre al abrir
  la app); pero cargar la fecha y el medio de pago directo al crear el
  gasto — en "Registrar compra/gasto", "Registrar compra de stock" o al
  "Marcar como comprada" una orden de compra — solo dejaba esos datos
  anotados como referencia, sin crear ningún compromiso. El gasto
  quedaba "Pendiente" (nunca "Programado") y no se marcaba solo como
  pagado al llegar la fecha — alguien tenía que acordarse de entrar y
  tocar "Registrar pago →" a mano más adelante.
  - **Arreglo:** los tres lugares de carga ahora usan el mismo mecanismo
    que ya tenía "Registrar pago →" (`aplicarCompromisoDePago`): si la
    fecha cargada ya llegó, se aplica al toque (sale la plata ya); si es
    futura, queda "Programado" y madura solo. También se sumó un
    selector de "Fondo que paga" en esos tres formularios (antes solo
    estaba en "Registrar pago →") para cuando el medio elegido es FIMA.
    Quedan así los 3 estados esperados sin importar por cuál de los
    cuatro caminos se cargó: sin fecha → Pendiente, con fecha futura →
    Programado, fecha ya llegada → Pagado. Editar la fecha de un gasto
    todavía sin pagar (Pendiente o Programado) también actualiza el
    compromiso — antes, editar la fecha de un "Programado" no tocaba el
    compromiso ya creado y maduraba solo con la fecha vieja.
  - **Bug relacionado, encontrado en el camino:** si un gasto "Programado"
    se terminaba pagando antes de la fecha prevista (por "Registrar pago
    →"), el compromiso viejo sin aplicar quedaba pegado en el registro —
    y cuando llegaba esa fecha vieja, `reconciliarPagosProgramados` lo
    volvía a aplicar, **descontando la plata dos veces**. Ahora, tanto
    `aplicarCompromisoDePago` como `submitFinalizarPago` sacan cualquier
    compromiso previo todavía sin aplicar antes de cargar el nuevo — sin
    tocar nunca lo que ya se pagó de verdad.
  - **Límite conocido:** no soporta programar el mismo gasto en dos
    fechas futuras distintas a la vez (ej. mitad con cheque a 30 días y
    mitad a 60) — el segundo compromiso reemplaza al primero en vez de
    sumarse. Es un caso raro y ya era poco claro antes de este arreglo;
    si hace falta avisá para verlo aparte.
  - **Cuidado con los datos ya cargados antes de este arreglo:** un gasto
    viejo con una fecha de pago ya pasada y sin nada pagado de verdad
    (el patrón atascado que motivó este arreglo) **no se toca solo** al
    desplegar esto — nada corre retroactivamente sobre lo ya cargado.
    Sigue viéndose "Pendiente" igual que antes hasta que alguien lo
    edite. Y ahí se puso especial cuidado: si se edita ese gasto viejo
    por otro motivo (por ejemplo corregir el detalle) sin tocar la fecha
    ni el medio de pago, el guardado NO arma el compromiso ni descuenta
    plata — solo se arma/actualiza el compromiso cuando la edición
    realmente cambia la fecha o el medio (una decisión deliberada), o
    cuando ya había un compromiso "Programado" (creado con este mismo
    arreglo) y se le edita el monto. Sin este cuidado, guardar cualquier
    cambio menor en un gasto viejo con fecha pasada habría descontado la
    plata de golpe como efecto secundario, sin que nadie lo pidiera.
  - Probado en un entorno aislado: cargar un gasto con fecha futura
    (queda Programado, no descuenta caja) y con fecha de hoy (queda
    Pagado, descuenta caja al toque); editar la fecha de uno Programado
    a otra fecha futura (un solo compromiso, con la fecha nueva, no
    duplica); pagar uno Programado antes de tiempo por "Registrar pago
    →" (reemplaza el compromiso viejo, descuenta una sola vez, y
    `reconciliarPagosProgramados` corrido después no vuelve a
    descontar); "Registrar compra de stock" con fecha futura (mismo
    comportamiento); "Marcar como comprada" una orden con medio FIMA y
    fecha futura (aparece el selector de fondo, queda Programado sin
    descontar el fondo todavía); un gasto viejo simulado con fecha
    pasada y sin pago real: editar solo el detalle no activa nada (sigue
    Pendiente, caja sin cambios), pero cambiar deliberadamente la fecha
    sí lo aplica; editar solo el monto de un gasto ya Programado
    actualiza el compromiso pendiente al monto nuevo.
- **Nuevo: obra sin presupuesto (total $0) — se inicia y se gestiona
  igual, pero sin comparaciones que no tienen sentido.** Una obra que se
  inicia directamente sin pasar por el armador de presupuesto (o que se
  armó dejando todo en $0 a propósito) se identifica automáticamente
  (`obraSinPresupuesto()` — suma de materiales+mano de obra+logística+
  estadía presupuestados = $0) y en toda la app se le deja de comparar
  el costo real contra un presupuesto que no existe:
  - **Tabla de Obras y Dashboard:** en vez de la barra de "Desvío
    costos" (que antes mostraba un % sin sentido, como si todo gasto
    estuviera "100% por encima" de un presupuesto de $0), muestra "Sin
    presupuesto — $X gastado".
  - **Costos por categoría** (en el detalle de la obra): cada card
    muestra el costo real solo, sin barra de %.
  - **"Presupuesto → Facturación"**: se oculta entero (no hay nada que
    mostrar ahí).
  - **Card de "Ingresos"**: en vez del "X% cobrado" (que con presupuesto
    $0 siempre daría "0% cobrado" aunque hubiera cobros reales
    cargados), muestra directo "Cobrado: $X".
  - **"Presupuestado vs. real — detalle"**: cada fila muestra "--" en
    Presupuestado y en Diferencia, y el valor real en la columna Real
    — incluidas las filas de comisión vendedor, ganancia neta y el
    reparto de socios/AQ (que siguen calculándose con la plata real,
    solo que ya no hay un valor presupuestado contra el cual compararlas).
  - **KPI "obras por encima del presupuesto"** (Dashboard): deja afuera
    del conteo a las obras sin presupuesto — antes las contaba a todas
    como "por encima" apenas tuvieran algún gasto real cargado.
  - **"Editar presupuesto"** sigue apareciendo siempre, sin cambios —
    para si en algún momento se quiere cargar uno (aunque sea solo para
    fijar la comisión del vendedor o el reparto de socios, sin
    necesariamente presupuestar costos).
  - Probado en un entorno aislado: una obra sembrada con presupuesto en
    $0 pero con cobros y gastos reales cargados muestra "Sin
    presupuesto" en Dashboard y en la lista de Obras, no muestra la
    card "Presupuesto → Facturación", muestra "Sin presupuesto" en las
    cards de costos por categoría, "--" en la tabla de presupuestado
    vs. real, "Cobrado: $X" en Ingresos, y el botón "Editar presupuesto"
    sigue presente; una obra con presupuesto normal, probada en paralelo,
    sigue mostrando todo exactamente igual que antes (sin "Sin
    presupuesto" en ningún lado, con sus % de desvío normales).
- **Nuevo: orden de la tabla de Obras y card de obras excedidas en
  Resultados.**
  - La tabla de Obras ahora ordena por fecha de inicio (de más antigua a
    más nueva) y deja las obras en estado "finalizada" todas al final
    (también ordenadas por fecha entre ellas) — para que no se vayan
    acumulando arriba y tapando las obras activas.
  - Resultados suma una card "Obras excedidas este mes": cuenta las
    obras que tuvieron algún gasto pagado ese mes puntual y que, mirando
    su costo real acumulado hasta hoy, están por encima de su
    presupuesto total (las obras sin presupuesto quedan afuera del
    conteo, coherente con el cambio anterior) — la nota de la card lista
    los códigos de esas obras.
  - Probado en un entorno aislado: 4 obras con distintas fechas y
    estados confirman el orden esperado (activas por fecha, finalizadas
    al final); una obra con un gasto cargado en el mes seleccionado que
    supera su presupuesto aparece contada y nombrada en la card nueva,
    mientras que una obra con gasto ese mes pero dentro de presupuesto
    no se cuenta.
- **Nuevo: Planilla de Pagos — sección de pagos pendientes/programados.**
  Hasta ahora la Planilla de Pagos de cada obra (`obraPlanillaPagos`) solo
  sumaba Impuestos, Materiales a reponer (solo stock consumido, no lo
  comprado directo para la obra), Combustible y Comisiones — los gastos
  "normales" de la obra (materiales, mano de obra, logística, etc.)
  todavía sin pagar no aparecían en ningún lado de la planilla, así que
  el equipo no veía ahí cuánto había que separar para esas compras ya
  comprometidas.
  - Se agregó una sección "Pagos pendientes / programados" (card y PDF)
    que lista cada gasto de la obra (`tipo:'obra'`) cuyo estado sea
    Pendiente o Programado — concepto, categoría, proveedor, monto,
    fecha de pago y estado — con su subtotal.
  - Ese subtotal ahora se suma al "Total pagos" (y resta de la
    "Diferencia" para jornales), porque es plata que el equipo va a
    tener que pagar sí o sí.
  - Deja afuera lo ya Pagado/Parcial (ya salió, o ya cuenta como costo
    real) y las órdenes de compra todavía no marcadas "comprada" (esas
    no generaron un pago con monto/fecha firme todavía).
  - Probado en un entorno aislado: una obra con 6 gastos sembrados (uno
    pagado, uno sin fecha, uno con fecha pasada sin compromiso aplicado,
    uno programado a futuro, uno parcial y uno de stock con `obraId`
    nulo) — la sección solo lista los 3 que corresponden (sin fecha,
    fecha pasada y programado), con el subtotal correcto, tanto en la
    card como en el PDF; los demás no aparecen.
- **Fix crítico: los saldos de los 7 fondos de FIMA podían quedar mal
  calculados, incluso arrastrando contaminación vieja para siempre.** El
  dueño reportó fondos "Obras" y "Costos Fijos" en negativo
  (`-$400.000` y `-$150.000`) a pesar de que los movimientos cargados
  (un aporte de $7.100.000 a Obras, varios ingresos a Costos Fijos, unos
  pocos egresos) daban saldos muy positivos a mano.
  - **Causa de fondo — mismo problema que ya tuvo `real` (costo de las
    obras):** `state.fondos` **no se calculaba solo** — era un contador
    que se sumaba/restaba a mano en ~10 lugares del código (registrar,
    editar o eliminar un movimiento de FIMA, "Registrar pago →",
    revertir un pago, eliminar un gasto, marcar una OC/stock comprado
    con fondo FIMA, un pago programado que madura). Cualquier bug
    histórico de sincronización en cualquiera de esos puntos podía
    haber dejado el número mal en algún momento, y como nada lo
    recalculaba desde cero, el error quedaba pegado para siempre.
  - **Causa concreta encontrada:** al combinar tras un conflicto de
    guardado o en el auto-refresco (cada 60s), la app trae el estado
    del servidor y lo recombina con lo local — pero **`state.fondos` (y
    `state.caja`) quedaban afuera de esa combinación**: solo se
    recombinan las listas (pagos, movimientos, obras, etc.), así que un
    cambio local a un saldo de fondo hecho justo en el medio de esas
    operaciones se pisaba directo con la copia del servidor de ese
    instante y se perdía sin dejar rastro. Ya estaba anotado como
    límite conocido en este archivo — con meses de uso y varios bugs de
    sincronización ya arreglados en el camino, la contaminación se fue
    acumulando.
  - **Arreglo:** los 7 saldos de fondo ahora se calculan siempre desde
    el origen real de la plata (`recomputeFondos()`) — la suma de
    `movimientosFima` de cada fondo (ingresos suman, egresos restan) —
    en vez de mantenerse a mano. Se recalcula después de cualquier
    alta/edición/baja de un movimiento o de un pago con fondo FIMA, y
    también después de combinar tras un conflicto de guardado o el
    auto-refresco (que es donde hoy se pierden). El botón "✎ Editar
    fondo" (para cargar un saldo inicial o corregir a mano) ya no
    sobreescribe el número directo — ahora carga un movimiento "Ajuste
    manual de saldo" por la diferencia, así el ajuste queda visible en
    el historial y el total se sigue calculando siempre desde ahí.
  - **Reparación automática al abrir la app:** `bootstrap()` recalcula
    los 7 fondos una vez al cargar (`repararFondos()`, mismo patrón que
    ya existía para el costo real de las obras) y, si corrige algo, lo
    guarda enseguida — así los fondos ya contaminados (los reportados y
    cualquier otro con el mismo problema, aunque hoy no se note) se
    corrigen solos en cuanto alguien abra la app con esta versión.
  - `state.caja` tiene el mismo riesgo de fondo (también queda afuera de
    la combinación tras un conflicto/auto-refresco) pero no está atada a
    una sola lista como `movimientosFima` — recalcularla necesita mirar
    cobros de todas las obras más pagos aplicados. Queda pendiente para
    una vuelta aparte si hace falta.
  - Probado en un entorno aislado: (a) se sembraron los 9 movimientos
    exactos reportados por el dueño junto con los saldos contaminados
    (`obras:-400.000`, `costosFijos:-150.000`) y `repararFondos()` los
    corrige a los valores esperados a mano (`obras:5.967.000`,
    `costosFijos:590.000`); (b) un ingreso nuevo a un fondo solo mueve
    ese fondo; (c) eliminar y editar un movimiento ajustan el saldo
    correctamente; (d) "Editar fondo" genera el movimiento de ajuste
    esperado; (e) "Registrar pago →" con fondo FIMA descuenta el fondo
    elegido — sin errores de consola en ningún caso.
- **Nuevo: eliminar un consumo de stock cargado en una obra.** El material
  que se descuenta de stock al registrar un gasto con "Usar de stock" no
  tenía forma de borrarse — a diferencia del resto de los gastos de la
  obra, esa fila no tenía ningún link de "Eliminar". Ahora sí: le devuelve
  la cantidad al material en Stock y recalcula el costo real de
  Materiales de la obra (`recomputeObraReal`), igual que cualquier otra
  baja que toque esas listas. Probado en un entorno aislado: registrar un
  consumo (baja el stock y sube el real de la obra) y eliminarlo después
  (el stock vuelve al valor original y el real de la obra vuelve a $0).
- **Nuevo: extra de viaje para obras en las que el equipo viaja
  ($80.000 por día trabajado).** En el cuadro de "Jornales de la obra" se
  agregó una columna "Viaje" (checkbox por trabajador asignado, al lado
  de "Horas extra") — a diferencia de las horas extra (un número que se
  carga suelto por obra, sin atar a un día puntual), el extra de viaje
  sale solo de los días que ese trabajador ya tiene marcados "trabajado"
  en esa obra puntual: no hay nada que cargar aparte, así nunca se
  desincroniza de lo que realmente está tildado en el calendario.
  - Se refleja en el costo real de Mano de obra de la obra
    (`obraJornalesCostoReal`, igual que ya hacían las horas extra) y en
    Jornales → historial mensual, con una columna "Viaje" nueva — a
    diferencia de las horas extra (que se atribuyen enteras a la
    quincena de la fecha de inicio de la obra, una aproximación ya
    conocida), el extra de viaje se atribuye a la 1ª o 2ª quincena según
    **la fecha real de cada día trabajado**, sea cual sea la fecha de
    inicio de la obra.
  - No necesitó redeploy de backend: viaja adentro del mismo JSON
    (`jornalesConfigJSON`) donde ya se guardaban `asignados` y
    `horasExtra`, así que un campo nuevo ahí adentro no toca el esquema
    del Sheet.
  - Sigue sin generar gasto ni movimiento de FIMA — mismo criterio que
    el resto del sueldo (se gestiona aparte, como costo fijo).
  - Probado en un entorno aislado: marcar a un trabajador como "de
    viaje" en una obra y tildarle 2 días trabajados (uno en cada
    quincena de septiembre) — el extra del mes da $160.000 exactos, el
    desglose por quincena da $80.000 en cada una, `sueldoPorQuincena`
    suma ese monto a cada quincena, el costo real de Mano de obra de la
    obra incluye los $160.000, y el historial mensual de Jornales
    muestra el monto en la columna nueva — sin errores de consola.
- **Nuevo: control de movimientos duplicados en FIMA.** El dueño reportó
  valores duplicados en FIMA, sin saber si era carga doble a mano o un
  problema de la app. Se encontraron las dos cosas posibles:
  - **Bug (causa probable de duplicados de movimientos viejos):**
    `repararIdsFima()` les asignaba a los movimientos viejos sin `id` un
    id **al azar** (`newId`). Si dos dispositivos abrían la app casi a la
    vez, cada uno le inventaba un id distinto al mismo movimiento, y al
    combinar tras un conflicto/auto-refresco `unionPorId` los tomaba como
    dos movimientos distintos y guardaba los dos (lo mismo pudo pasar
    entre el 19/09 y el 20/09, antes del redeploy que agregó la columna
    `id`, cuando el id no llegaba a persistirse). **Arreglo:** el id de un
    movimiento viejo ahora es determinístico (`idDeterministicoFima` —
    hash del contenido + número de ocurrencia de ese mismo contenido), así
    todos los dispositivos calculan el mismo id para el mismo movimiento.
  - **Aviso al registrar/editar:** antes de guardar un movimiento nuevo (o
    al cambiarle el monto a uno existente), si ya hay otro con el mismo
    fondo, tipo y monto con fecha dentro de ±3 días
    (`movimientosFimaParecidos`), pide confirmación mostrando cuáles son —
    "Cancelar" no guarda nada; "Aceptar" lo guarda igual (puede haber
    movimientos iguales legítimos).
  - **Marca en la tabla + limpieza:** las filas idénticas (misma fecha,
    fondo, tipo, monto y concepto — sin distinguir mayúsculas/espacios)
    se pintan en rojo con la etiqueta "Posible duplicado", y arriba de la
    tabla aparece un contador con un link "Eliminar duplicados"
    (`eliminarDuplicadosFima`) que deja uno de cada grupo y recalcula los
    saldos. Si el grupo es un egreso con gastos propios vinculados en
    Pagos, borra también los gastos sobrantes — pero solo si hay más de
    uno (carga doble a mano); si hay uno solo (duplicado por el bug de
    sincronización), se conserva porque corresponde al movimiento que
    queda. Los borrados se marcan en `eliminadosLocalmente`, así no
    resucitan en la próxima sincronización.
  - No necesitó redeploy de backend.
  - Probado en un entorno aislado: ids determinísticos iguales entre dos
    "dispositivos" y distintos entre dos movimientos idénticos (el merge
    ya no duplica); marca y contador con 3 grupos sembrados; "Eliminar
    duplicados" deja uno por grupo, saldos correctos y conserva el único
    gasto vinculado; con carga doble a mano (2 movimientos + 2 gastos)
    queda 1 y 1; el aviso aparece con monto igual dentro de ±3 días
    (Cancelar no guarda, Aceptar sí) y no aparece con fecha a 9 días ni
    con otro monto.
- **Nuevo: centavos en toda la app.** A pedido del dueño, todos los montos
  se muestran siempre con 2 decimales (`fmt`/`fmtUsd` pasaron a formatear
  con centavos; `fmtDec`/`fmtUsdDec`, que antes eran el formato con
  centavos reservado para las OC, quedaron como alias). Internamente los
  montos nunca se truncaban — era solo cómo se mostraban. Excepción
  deliberada: las 3 cards grandes del Dashboard (liquidez, ganancia real,
  pagos pendientes) y los saldos de los 7 fondos de FIMA siguen
  redondeados al peso (`fmtRedondo`), para leerse de un vistazo.
  - Todos los campos numéricos de carga aceptan centavos (`step="0.01"`,
    salvo los de horas con paso 0,5). Los campos que se prellenan con un
    monto calculado (monto final de una OC con IVA, saldo/deuda a pagar,
    saldo del fondo al editarlo) se redondean a centavos (`r2`).
  - **Bug evitado de paso:** con centavos, sumar pagos parciales puede dar
    1000.0999999 en vez de 1000.10 (así maneja los decimales la
    computadora) y dejaba un gasto "Parcial" para siempre con saldo
    "$ 0,00". `pagoEstado`, `pagoSaldo`, el pago a proveedor
    (`submitPagoProveedor`) y "Editar fondo" ahora comparan con un margen
    de medio centavo (`MEDIO_CENTAVO`) — este último para no generar un
    "Ajuste manual de saldo" de fracciones de centavo al guardar sin
    cambiar nada.
  - Las celdas de montos (`.num`, pantalla y PDFs) ya no se parten en dos
    renglones con los números más largos (`white-space:nowrap`).
  - **Corrección posterior (reportada por el dueño):** ese `nowrap` también
    se aplicaba a los títulos de columna (`th.num`), así que las tablas
    anchas (historial de Jornales, Pagos) quedaban más anchas que su
    recuadro y el texto se salía por la derecha. Ahora los títulos sí se
    parten en dos renglones (`th.num{white-space:normal}`), el espacio
    entre columnas bajó de 12px a 9px, y `.card-table` tiene
    `overflow-x:auto` — si una tabla igual no entra (celular), se desliza
    de costado dentro del recuadro en vez de salirse. Probado a 1366px:
    Jornales y Pagos entran completas sin desbordar. Pendiente aparte (ya
    existía antes): en celular, los botones de filtro de Pagos no bajan
    de renglón y hacen que la página entera se desborde de costado.
  - No toca el backend (los montos ya se guardaban con decimales).
  - Probado en un entorno aislado: formatos ($ 1.234,50 / US$ 1,234.50 /
    cards redondeadas), un movimiento de FIMA cargado con $1.234,56 queda
    guardado y mostrado exacto, pagos parciales con centavos
    (0,1+0,2 y 500,05+500,05) quedan "Pagado" con saldo $0,00, "Editar
    fondo" sin cambios no genera ajuste, y capturas de Dashboard, Pagos,
    FIMA y detalle de obra sin errores de consola.
- **Fix definitivo: lo borrado volvía a aparecer (y otras variantes del
  mismo problema de sincronización).** El dueño reportó que borraba los
  duplicados de FIMA y "alguien entra y los vuelve a ver". Reproducido con
  dos pestañas: el registro de borrados (`eliminadosLocalmente`) solo
  conocía lo borrado por ESA pestaña. Una pestaña abierta desde antes del
  borrado seguía teniendo el registro en memoria y, al sincronizar, veía
  "lo tengo yo y el servidor no" — lo mismo que algo recién cargado sin
  guardar — así que lo volvía a agregar y lo guardaba de nuevo. Afectaba
  cualquier borrado de la app (no solo FIMA). Además los arreglos
  anteriores "no quedaban" porque una pestaña/celular abierto hace días
  sigue corriendo la versión vieja de la app hasta que se recarga.
  Se cerró en cuatro capas:
  - **1) Cada pestaña recuerda qué vio en el servidor**
    (`vistosEnServidor`, registrado en `loadState` y al confirmar un
    guardado con la foto de lo enviado — `idsDeEstado`). En el merge
    (`unionPorId`, `mergeJornalesTrasConflicto`, `mergeObrasTrasConflicto`):
    si algo solo está en lo local pero YA estuvo en el servidor, lo borró
    otra persona → no se resucita; si nunca estuvo, es nuevo de acá → se
    conserva como siempre. Resguardo (`listaServidorSospechosa`): si el
    servidor devuelve una lista vacía y acá había ≥5 registros ya vistos,
    se toma como lectura fallida y no se borra nada.
  - **2) Anidados de la obra**, que eran los gaps ya anotados como
    pendientes: trabajadores asignados (`jornalesConfig.asignados` —
    "Quitar" ya no vuelve), documentos (borrar ya no vuelve), horas extra y
    viaje (se resuelven por trabajador: antes lo local pisaba SIEMPRE, así
    que una copia vieja podía pisar la corrección de otra persona) y
    comisión editada (`comisionOverride`, mismo problema — ahora por
    `marcarEditadoObra`).
  - **3) Backend: hoja `Eliminados`** (colección + id + fecha). La app
    manda sus borrados en cada guardado (`eliminadosParaEnviar`); el
    backend los registra, y tanto al guardar como al leer saca cualquier
    registro que figure ahí (`filtrarEliminados_`) — así ni una pestaña con
    la versión vieja de la app puede volver a guardar algo borrado. `doGet`
    devuelve también la lista (`eliminados`) y la app la respeta en el
    merge (`eliminadosEnServidor`). **Requiere redeploy** (checklist
    arriba); hasta entonces las capas 1, 2 y 4 ya funcionan solas.
  - **4) Actualización automática de versión** (`iniciarControlDeVersion`):
    cada 5 minutos (y al volver a la pestaña) la app compara el hash de su
    propio `index.html` publicado con el que cargó al abrir; si cambió,
    muestra un aviso "Hay una versión nueva — Actualizar ahora" y se
    recarga sola apenas es seguro (sin guardado pendiente, sin formulario
    abierto, sin estar en el armador de presupuesto, sin foco en un
    campo). Solo corre servida por http(s), no abierta como archivo.
  - De paso: en un refresco, los movimientos de FIMA viejos sin `id` que
    vinieran del servidor se combinaban todos bajo el mismo id vacío —
    ahora `loadState` les asigna el id determinístico antes de combinar.
  - **Pruebas guardadas en el repo** (`tests/sincronizacion/`, ver su
    README): corren la app en Chromium contra el `backend-AppsScript.gs`
    REAL sobre un Google Sheet simulado en memoria. Cubren: borrar
    duplicado con otra pestaña abierta que refresca y guarda (T1), la
    misma carrera vía conflicto de guardado (T2), una pestaña con la
    versión VIEJA de la app que intenta resucitar (T3, la frena el
    backend), quitar trabajador/horas extra/documento/comisión con una
    copia vieja abierta (T4), altas simultáneas en dos pestañas con
    borrados de por medio sin perder nada y ambas convergiendo a lo mismo
    que el servidor (T5), un alta y luego un borrado de otro dispositivo
    que aparecen/desaparecen solos (T6), y el resguardo de lista vacía
    (T7). Se verificó que T1 falla con la versión anterior (reproduce el
    bug reportado) y pasa con la nueva. También se probó la actualización
    automática sirviendo la app por http (no recarga si no cambió; con un
    formulario abierto no recarga pero muestra el aviso; al cerrarlo se
    recarga sola) y se re-corrieron las pruebas de duplicados de FIMA y de
    centavos, sin cambios.
- **Nuevo (28/10): costos fijos en grilla, orden de pago con firma
  digital, detalle de sueldo, adelantos y buscador al tipear.**
  - **Pagos → Costos fijos** (antes "Gastos fijos", en formato lista): una
    grilla de 3 meses (Anterior/Siguiente) con una fila por concepto
    (`state.costosFijos`: nombre, categoría, monto mensual de referencia,
    medio y día de pago — se agregan, editan y eliminan) agrupadas por
    categoría, y arriba el "Total mensual equivalente". Es **la misma
    información de siempre** (los pagos `tipo:'fijo'`) vista por mes:
    tocar una celda registra un gasto fijo normal (descuenta caja/fondo,
    puede quedar Programado) atado a ese concepto y mes (`costoFijoId` +
    `periodo`); la celda pasa a mostrar el monto con "✓ pagado". Los
    gastos fijos viejos sin concepto se ubican solos en el concepto con el
    mismo nombre, o en una fila propia (con link "Agregar como costo fijo
    mensual"). Eliminar un concepto no borra sus pagos.
  - **Jornales 1ª y 2ª quincena**: dos filas automáticas en la grilla;
    mientras no se registran muestran el cálculo de sueldos (ya restando
    adelantos). Ver la corrección del 29/10 más abajo: al registrarlas
    generan el gasto. (La primera versión, del 28/10, no generaba gasto y
    guardaba el control aparte en `pagosQuincena` — se descartó antes de
    desplegarse y no quedó nada de eso.)
  - **Adelantos de sueldo** (botón "+ Adelanto" en Jornales y en el
    detalle de cada persona): se cargan como un gasto fijo (categoría
    Sueldo) ya pagado — **descuenta caja** (o el fondo FIMA elegido) el
    día que se da — y se descuentan de la quincena elegida
    (`trabajadorId`, `descuentaPeriodo`, `descuentaQuincena` en el pago).
    Nueva columna "Adelantos" en el historial mensual y fila automática
    "Adelantos de sueldo" en la grilla. Eliminar el adelanto devuelve la
    plata. Si los adelantos superan la quincena, queda en $0.
  - **Detalle de sueldo** (link "Detalle" en el historial mensual, con
    PDF): por quincena, sueldo − ausentes (cant. y monto) + horas extra +
    días de viaje − adelantos = total, y el total del mes. Todo sale de
    `desgloseQuincena()`, que ahora es la única fuente del cálculo
    (`sueldoPorQuincena` la usa).
  - **Firmas digitales** (botón "✍ Firmas" en Órdenes de compra): las dos
    personas que firman siempre ("Solicitado por" y "Aprobación
    comercial") firman una sola vez con el dedo o el mouse; la imagen se
    guarda en los datos de la empresa y sale sobre la línea de firma en
    todas las OC y órdenes de pago. La de aprobación solo sale si la OC
    ya está autorizada/comprada. Se sacó "Recibí conforme".
  - **Orden de pago** ("⬇ Orden de pago" en una OC comprada con algún
    pago real): número OP-xxxx, proveedor, materiales, pagos realizados
    (fecha, medio, fondo, monto), total/saldo y las dos firmas.
  - **Buscador al tipear** (`comboHTML`/`sugerenciasHTML`): la obra en
    Registrar gasto y en movimientos de FIMA, el material en "Usar de
    stock" y en Registrar compra de stock — se escribe y aparecen las
    opciones que contienen ese texto en cualquier parte, sin importar
    mayúsculas ni acentos ("828" → "X-828"; también busca por cliente).
    El producto de un ítem de OC y el nombre/categoría al agregar
    material a stock sugieren lo ya cargado (se puede escribir algo
    nuevo). En la OC, la lista de obras con tilde suma un buscador.
    Registrar un gasto de obra sin elegir la obra ahora avisa (antes
    quedaba elegida la primera de la lista por defecto).
  - Sincronización: `costosFijos` y `pagosQuincena` se combinan como el
    resto de las colecciones (unión por id, borrados, editados); los
    datos de la empresa (firmas incluidas) editados en la pestaña ganan
    ante un conflicto/auto-refresco hasta que se guardan. En el backend,
    un guardado de una pestaña con la versión vieja de la app (que no
    conoce estas listas ni las firmas) no las borra.
  - **Requiere redeploy del backend** (checklist arriba). Hasta entonces
    todo funciona dentro de la sesión pero se pierde al recargar: los
    conceptos de costos fijos, las firmas, y el
    vínculo de un adelanto con su trabajador (la plata sí queda
    descontada, como un gasto fijo común).
  - Probado (`tests/sincronizacion/funciones-tests.js`, contra el backend
    real simulado): concepto + pago desde la grilla y persistencia,
    quincenas, adelanto (caja y descuento), detalle y PDF,
    firmas (con mouse y táctil) en OC/OP, una pestaña con la versión
    vieja que no borra nada de lo nuevo, conflicto entre dos pestañas, y
    el buscador. Las 20 pruebas de sincronización existentes siguen
    pasando, y la app nueva con el backend actual (sin redeploy) no da
    errores.
- **Cambio (29/10): registrar una quincena de jornales genera el gasto, y
  fix del doble conteo de sueldos en Resultados.** El dueño pidió que, en
  vez de ser solo un control, marcar la quincena la registre como gasto
  para que impacte en Resultados (antes los sueldos se cargaban a mano
  como gasto fijo; se pagan en efectivo, por transferencia o desde el
  fondo FIMA Jornales).
  - Las filas "Jornales — 1ª/2ª quincena" siguen mostrando el cálculo en
    gris hasta que se registran. Al registrar (monto calculado o
    corregido, fecha y medio — Efectivo, Transferencia o FIMA con su
    fondo, Jornales por defecto) se crea un gasto fijo categoría Sueldo
    ("Jornales 1ª quincena — Octubre 2026") atado a la quincena
    (`costoFijoId: 'jornales-1'|'jornales-2'` + `periodo`, en
    `vinculoJSON`): fecha de hoy o anterior → pagado (descuenta caja o el
    fondo); futura → programado. Editarlo desde la misma celda deshace lo
    aplicado y lo vuelve a aplicar con los datos nuevos
    (`revertirAplicacionesPago`, sacado de `revertirPago`) — nunca queda
    descontado dos veces. "Quitar registro" elimina el gasto y devuelve la
    plata. Se sacó por completo la colección `pagosQuincena` (y su hoja
    del backend, que todavía no se había desplegado).
  - **Fix de un error que ya existía:** Resultados contaba como egreso
    todos los egresos del fondo FIMA Jornales **y además** todos los
    pagos — pero un pago hecho con medio FIMA desde ese fondo, o un
    egreso cargado en "Registrar movimiento" (que también crea su gasto
    en Pagos), generan las dos cosas, así que se contaban **dos veces**.
    Ahora `jornalesFimaEgresos()` deja afuera los egresos que generó un
    pago (misma fecha, concepto y monto); solo suma los egresos sueltos.
  - Ojo: los sueldos ya no hay que cargarlos a mano como gasto fijo — se
    registran desde la grilla, si no se cuentan dos veces.
  - Probado (`funciones-tests.js`, F2): registrar con monto corregido y
    fecha de hoy (caja −monto, ✓ pagado, entra en Resultados); editar el
    monto (un solo gasto, caja ajustada a lo nuevo); fecha futura
    (programado, sin descontar); pagar desde FIMA Jornales (descuenta el
    fondo y cuenta una sola vez en Resultados); un egreso suelto de FIMA
    Jornales también una sola vez; persistencia y "Quitar registro" (la
    plata vuelve). Las pruebas de sincronización siguen pasando.
- **Nuevo (29/10): gastos variables y pestaña "Compras de materiales".**
  Hasta ahora un gasto podía ser solo de obra, fijo o de stock — algo como
  una herramienta o un viático terminaba como "gasto fijo – Otros".
  - Tipo nuevo `tipo:'variable'` ("Gasto variable") con sus categorías
    (`catVariableLabel`): Herramientas y equipos, Vehículos y combustible,
    Mantenimiento y reparaciones, Viáticos y comidas, Honorarios,
    Publicidad, Comisiones, Otros. Se elige en Registrar pago, en el tipo
    de una OC y en un egreso de FIMA ("Se registra en Pagos como": gasto
    fijo —como antes— o variable, con su categoría).
  - Pestañas de Pagos: Todos · **Compras de materiales** (junta lo que
    antes eran "Vinculados a obra" y "Reposición de stock", con filtro por
    categoría que incluye "Reposición de stock") · Costos fijos (grilla) ·
    **Gastos variables** (lista con filtro por categoría y PDF) ·
    Ingresos a FIMA · Proveedores. Como las claves de categoría se repiten
    entre tipos (ej. `otros`), el filtro de categoría usa "tipo|categoría"
    (`categoriaOptionsForPagosFilter`/`pagosFiltrados`). "Registrar pago"
    desde la pestaña Gastos variables ya viene con ese tipo elegido.
  - Resultados: los egresos y el gráfico muestran los variables como
    "Variable: <categoría>". Nombres de categoría y destino de un gasto
    salen de `categoriaPagoTxt` / `destinoPagoTxt` (en la columna
    destino, un gasto variable muestra su categoría).
  - Lo ya cargado no se mueve solo: desde "Editar" se puede cambiar un
    gasto de fijo a variable. De paso: editar un gasto de stock lo pasaba
    sin querer a "Gasto fijo" (el selector de tipo no tenía la opción
    stock); ahora queda como stock.
  - No necesita redeploy (usa las columnas tipo/categoría que ya
    existían).
  - Probado (`funciones-tests.js`, F7): alta desde la pestaña (tipo
    preseleccionado, descuenta caja), filtro por categoría, Compras de
    materiales con obra+stock y sin fijos/variables, filtro solo stock,
    editar un gasto de stock, Resultados, egreso de FIMA como variable, OC
    de tipo variable y persistencia. Las pruebas de sincronización siguen
    pasando.
- **Nuevo (29/10): gastos pagados desde FIMA imputables a una obra.** El
  dueño tenía egresos del fondo Obras (almuerzos, combustible, viáticos)
  que figuraban como costos fijos: un egreso de FIMA siempre creaba su
  gasto en Pagos como gasto fijo y **sin obra** (aunque el movimiento sí
  tuviera la obra), y esos gastos no tienen "Editar" (a propósito: cambiar
  monto/fecha/medio los desfasaría del movimiento de FIMA).
  - **Lo ya cargado:** link "Cambiar tipo" en los gastos que salieron de
    FIMA (`openModalCambiarTipoPago`) — cambia solo tipo (obra / fijo /
    variable), obra y categoría, nunca la plata. Pasado a obra, suma al
    costo real de esa obra (`recomputeObraReal`) y sale de Costos fijos.
    El egreso de FIMA ligado se actualiza con la misma obra para que sigan
    vinculados (revertir/eliminar el gasto lo busca por fondo + concepto +
    monto + obra).
  - **Lo nuevo:** en "Registrar movimiento" de FIMA, un egreso ahora pide
    "Se registra en Pagos como": **Gasto de obra** (obra + categoría de
    obra; es la opción por defecto en el fondo Obras), gasto fijo o gasto
    variable.
  - No necesita redeploy.
  - Probado (`funciones-tests.js`, F8): un gasto viejo como quedaban
    (fijo, sin obra, desde el fondo Obras) pasa a gasto de obra 748 /
    Combustible, suma al real de la obra, no cambia el fondo ni el total
    de egresos, sale de Costos fijos y queda guardado; eliminarlo después
    borra también el egreso de FIMA y devuelve la plata al fondo; un
    egreso nuevo del fondo Obras queda imputado a la obra (Estadía).
- **Nuevo (02/11): bonos por obra, firma de Tesorería y editar una OC ya
  comprada para repartirla entre obras.**
  - **Bonos / extras por obra** ("+ Bono" en Jornales y en el detalle de
    sueldo): trabajador, obra, monto, nota, fecha y la quincena en que se
    cobra. Se guardan en la obra (`jornalesConfig.bonos`, lista con id —
    viaja en `jornalesConfigJSON`, sin redeploy). Suman a esa quincena
    (`desgloseQuincena` → línea "Bono obra X"; por lo tanto también a la
    fila de jornales de Costos fijos y al gasto que se registra ahí) y al
    costo real de Mano de obra de la obra (`obraJornalesCostoReal`).
    Columna "Bonos" en el historial; se editan y eliminan desde el
    detalle. Al cambiar la obra de un bono se borra de la vieja y se crea
    con id nuevo en la nueva. Se combinan como los documentos de la obra
    (`unionPorId` con `eliminadosLocalmente.bonos` / `vistosEnServidor`).
  - **Firma de Tesorería** (Leandro Parodi): tercer firmante en "✍ Firmas"
    y tilde "Lleva firma de Tesorería" en el formulario de la OC
    (`o.firmaTesoreria`); si está, la OC y su orden de pago salen con las
    tres firmas. **Requiere redeploy** (checklist arriba).
  - **Editar una OC comprada**: "Editar" pide confirmación ("ya fue
    comprada, ¿igual querés editarla?") y ya no bloquea cambiar las obras
    (antes no se podía pasar de una a varias ni cambiar a cuáles iba). Con
    más de una obra aparece una columna "Obra" por material. Si queda (o
    estaba) repartida entre varias, al guardar `reasignarPagosOcComprada`
    deshace lo aplicado de los pagos viejos, los borra y crea uno por obra
    según el subtotal de sus materiales, repartiendo también cada pago ya
    hecho (fecha, medio, fondo, programados) en la misma proporción — el
    total que salió de caja o de cada fondo no cambia, solo a qué obra se
    imputa.
  - **Fix de sincronización encontrado en las pruebas:** la marca de "lo
    edité yo" (`editadosLocalmente`) no se limpiaba nunca, así que una
    pestaña que alguna vez editó un registro lo hacía volver si otra
    persona lo borraba después (en las listas principales lo frenaba la
    hoja `Eliminados` del backend, pero no en lo que vive dentro de una
    obra, como bonos o documentos). Ahora un guardado confirmado limpia la
    marca de lo que guardó (`contadorEdiciones` /
    `limpiarEdicionesGuardadas`), salvo que se haya vuelto a editar
    mientras se guardaba.
  - Probado (`funciones-tests.js`, F9–F11): bono que suma a la quincena y
    al real de la obra, historial, detalle, Costos fijos, persistencia,
    edición y un bono borrado que no vuelve aunque otra pestaña que lo
    había editado guarde después; firma de Tesorería en OC y OP solo con
    el tilde, y guardada; OC comprada de una obra repartida entre dos (dos
    pagos 6.000/4.000 pagados, real de cada obra, fondo FIMA y total de
    egresos sin cambios, egresos de FIMA repartidos por obra; eliminar uno
    devuelve solo su parte). Las pruebas de sincronización siguen pasando.
- **Nuevo (03/11): valores de jornales configurables, trabajadores por día
  y presentismo.** Los valores estaban fijos en el código (hora extra
  $10.000, viaje $80.000, descuento por ausencia $100.000) y había un solo
  tipo de trabajador (mensual).
  - **"⚙ Valores de jornales"** (Jornales): hora extra, viaje por día,
    descuento por ausencia, presentismo mensual y faltas permitidas para
    cobrarlo — los edita el negocio (`datosEmpresa.valoresJornales`, con
    los valores de antes por defecto: `VALORES_JORNALES_DEFAULT`).
    **Valores propios por persona** en Editar trabajador
    (`trabajador.valores`; vacío = el general). Todo el cálculo pasa por
    `valorJornal(trabajador, clave)`.
  - **Tipo de trabajador** (`trabajador.tipo`): `mensual` (en blanco, como
    siempre) o `dia` (en negro): cobra días trabajados × `valorDia`, las
    ausencias no descuentan (simplemente no se pagan), no tiene
    presentismo; suma horas extra, viaje y bonos y resta adelantos igual
    que los mensuales; se paga por quincena. Al costo de la obra se le
    imputa su valor por día (`sueldoDiarioTrabajador`).
  - **Presentismo** (solo mensuales): se suma en la 2ª quincena si en el
    mes no tuvo más ausencias que las permitidas (0 por defecto). Línea
    propia en el detalle de sueldo (también avisa cuando no corresponde).
  - Cambiar un valor recalcula lo que se muestra de meses anteriores; las
    quincenas ya registradas como pagadas (gasto) no cambian.
  - **Requiere redeploy** (checklist arriba). Hasta entonces se pierden al
    recargar: el tipo/valor por día de cada trabajador, sus valores
    propios y los valores generales (vuelven los de antes).
  - Probado (`funciones-tests.js`, F12): valores de siempre sin tocar
    nada; valores generales editados; valor propio que pisa al general
    solo para esa persona; trabajador por día (2 días × 45.000 en la 1ª
    quincena, la ausencia no descuenta, 1 día en la 2ª, costo de la obra
    +135.000, detalle con días × valor); presentismo (con una falta no,
    sin faltas sí, solo en la 2ª quincena); persistencia en la planilla y
    otra pestaña que calcula igual. El resto de las pruebas siguen
    pasando.
- **Cambio (03/11): pestañas de Pagos por tipo de gasto.** La pestaña
  "Compras de materiales" (que en realidad mostraba todos los gastos de
  obra — combustible, estadía, etc. — más la reposición de stock) se
  separó en dos: **Gastos de obra** (`tipo:'obra'`, con filtro por
  categoría de obra) y **Compras de stock** (`tipo:'stock'`, pestaña
  aparte). Quedan: Todos · Gastos de obra · Costos fijos · Gastos
  variables · Compras de stock · Ingresos a FIMA · Proveedores. "+
  Registrar pago" abre el formulario de la pestaña en la que se está
  (`registrarPagoDesdePestana`): gasto de obra o variable con el tipo ya
  elegido, o la compra de stock. Solo de pantalla, sin cambios de datos ni
  de backend. Probado (`funciones-tests.js`, F7).
- **Cambio (11/12): filtro de estados múltiple en la lista de Obras.** El
  desplegable de Estado (un solo estado o "Todos") pasó a ser casillas
  tildables, una por estado (`ESTADOS_OBRA`): se ven las obras de
  cualquiera de los estados tildados; sin ninguno tildado se ven todas.
  Accesos rápidos "Todas" y "Solo en curso". La primera vez arranca con
  "Obra en curso"; después **recuerda lo último tildado en ese
  dispositivo** (`localStorage`, clave `aq-filtro-estados-obra`, a pedido
  del dueño — si el navegador no permite guardarlo, vuelve a "en curso").
  Se combina con el buscador y las fechas como antes. Solo de pantalla,
  sin backend. Probado en Chromium: por defecto solo en curso; en curso +
  finalizada + borrador; al volver a abrir recuerda la selección;
  "Todas", ninguna tildada (= todas), "Solo en curso" y combinado con el
  buscador.

- **Nuevo (11/12): barra superior, buscador global, accesos rápidos,
  asistencia del día (celular), resumen anual y crédito en el menú.**
  - **Barra superior fija** (`.app-topbar`): el botón ☰ ya no flota
    tapando el título de la sección; queda en una barra propia con el
    nombre de la sección actual (`actualizarTituloBarra`) y un **buscador
    global** (obras por código/cliente, órdenes de compra, proveedores y
    personal — Enter abre el primero, Esc cierra).
  - **Accesos rápidos** en el Dashboard: Registrar gasto, Nueva orden de
    compra, Registrar cobro (elegís la obra tipeando y abre su cobro) y,
    **solo en el celular**, "Marcar asistencia de hoy".
  - **Asistencia del día** (Jornales, **solo en el celular** — a pedido
    del dueño, es un acceso rápido para el encargado; en la computadora
    se sigue usando la grilla semanal): una tarjeta por persona con
    Trabajó / Ausente / Sin obra y la obra tipeando; propone la última obra
    en la que trabajó. Escribe en los mismos `state.jornales` que la
    grilla (con `marcarEditadoDia`), sin tocar el guardado.
  - **Avisos de confirmación** (toast) al registrar gasto, OC, cobro,
    pago, adelanto, bono, quincena, movimiento FIMA y compra de stock.
  - **Resumen anual** (nueva sección en el menú, con PDF): KPIs del año
    contra el anterior, gráfico de ingresos/egresos por mes, tabla mes a
    mes por tipo de gasto y resultado por obra. Se arma con
    `computeMesResultado` de cada mes, así coincide con Resultados.
  - Al pie del menú: "Desarrollado por Emprender en Orden®".
  - Solo de pantalla, sin backend ni cambios al guardado.
  - Probado en Chromium contra el backend simulado: título de la barra,
    barra fija al bajar, buscador, accesos rápidos, asistencia (oculta en
    computadora, visible a 390px, se guarda en la planilla), totales del
    resumen anual iguales a la suma de los 12 meses, PDF. Las suites
    `sync-tests.js` y `funciones-tests.js` siguen pasando.
- **Nuevo (11/12): diseño para celular y app instalable.** Aplicado el
  diseño aprobado por el dueño (canvas "Aislaciones Quilmes en el
  celular"). Todo vive en `@media (max-width:860px)` — en la computadora no
  cambia nada (menú lateral, tablas y formularios como siempre).
  - **Menú inferior** (`.bottom-nav`): Inicio · Obras · Jornales · Pagos ·
    **Más**. El menú lateral se oculta en el celular. «Más» (`#view-mas`,
    vista `mas`) junta Órdenes de compra (con las pendientes), FIMA, Stock,
    Resultados, Resumen anual, Datos de la empresa, Firmas, Valores de
    jornales y el crédito "Desarrollado por Emprender en Orden®".
    `marcarMenuInferior` marca el botón según la vista.
  - **Barra superior**: marca AQ + nombre de la sección + lupa que despliega
    el buscador general. El título grande repetido de cada sección se oculta.
  - **Listas como tarjetas**: las tablas de `TABLAS_CARDS` (obras, pagos,
    OC, FIMA, stock, proveedores, vencimientos, Resultados, IVA) se ven como
    una tarjeta por fila. `prepararTablasCards` (con un MutationObserver
    sobre `main`) etiqueta cada celda con el título de su columna
    (`data-label`) y marca las vacías ("—") para no mostrarlas. Las tablas
    que se leen por columnas (grilla semanal y historial de Jornales,
    Costos fijos, Resumen anual, Presupuestado vs. real, Planilla de Pagos)
    se deslizan de costado con la primera columna fija.
  - **Pestañas** de Pagos/OC en una fila que se desliza; estados de Obras
    como píldoras. **Formularios** suben desde abajo, casi a pantalla
    completa, con los botones fijos abajo y grandes; campos a 16px para que
    el iPhone no haga zoom.
  - **App instalable (PWA)**: `manifest.webmanifest`, `sw.js` e íconos
    (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`,
    `apple-touch-icon.png`) en la raíz del repo. «Más» → "Instalar" usa el
    aviso del navegador (Android/Chrome) o explica los pasos (iPhone:
    Safari → Compartir → Agregar a inicio). El service worker **solo**
    maneja la página y los íconos: la página se pide siempre a la red
    primero (la copia guardada solo se usa sin conexión) y **nunca** toca
    los pedidos al Apps Script ni a otros dominios — el guardado y la
    lectura de la planilla no cambian, y el control de versión sigue
    funcionando igual.
  - No toca el backend ni el guardado.
  - Probado en Chromium a 390px contra el backend simulado: ninguna sección
    se desborda de costado (Dashboard, Obras, detalle de obra, Jornales,
    Pagos, Costos fijos, Más, OC, FIMA, Stock, Resultados, Resumen anual),
    menú inferior y «Más», buscador, formularios. Servida por http: service
    worker activo, manifest e íconos, una versión nueva publicada se
    detecta y se abre al recargar, sin conexión abre la última copia. En la
    computadora todo igual. Las suites `sync-tests.js` y
    `funciones-tests.js` siguen pasando.
- **Fix (14/12): Planilla de Pagos de la obra — la Diferencia daba negativa
  en obras con ganancia, y la ganancia a repartir estaba inflada.** El dueño
  reportó la obra X-953 (sin jornales, con buena ganancia) con Diferencia
  −$216.379.
  - **Causa:** la ganancia a repartir (`obraDistribucionGanancia`) se
    calculaba como cobrado (CON IVA) − costo real (con IVA), sin restar el
    IIBB ni la comisión del vendedor. Así quedaban adentro del reparto a
    socios/AQ el IVA a pagar, el IIBB y la comisión, que la Planilla además
    apartaba en sus propias líneas (contados dos veces). Encima, los gastos
    de la obra (pendientes, combustible) se restaban dentro de esa ganancia
    y otra vez como líneas propias.
  - **Arreglo — ganancia neta real** = cobrado sin IVA − IIBB − comisión
    vendedor − costo real sin IVA (costo real menos el crédito de IVA de los
    gastos de la obra, `obraIvaCredito`). Es la misma función que usa
    "Presupuestado vs. real", así que ahí también cambian la ganancia y los
    montos de cada socio y AQ (la fila pasó a llamarse "Ganancia neta a
    repartir (sin IVA, IIBB ni comisión)", comparable con la del
    presupuesto: beneficio − descuento).
  - **Planilla de Pagos** (pantalla y PDF), pensada para que el tesorero
    sepa qué plata guardar para cada pago futuro: arriba Cobrado − lo ya
    pagado de la obra (por categoría) = **Disponible**; abajo solo lo que
    falta pagar — IVA, IIBB, pagos pendientes/programados (y el saldo de un
    parcial), materiales de stock a reponer, comisión del vendedor y la
    ganancia a repartir desglosada (% y monto de cada socio y AQ). Se sacó
    la sección "Combustible" (un combustible ya pagado está en "ya pagado";
    uno pendiente, en pendientes). **Diferencia = Disponible − Total a
    apartar**, que ahora es exactamente lo que queda para los jornales de
    la obra (están en el costo real pero no generan un gasto propio).
  - Ojo: las obras ya repartidas con el cálculo viejo se repartieron de
    más (por la parte de IVA, IIBB y comisión).
  - Sin cambios de backend ni de datos.
  - Probado en Chromium: la X-953 con sus datos reales da ganancia
    $1.088.910,60 (LF/LP $362.933,90, AQ $363.042,79), disponible =
    total a apartar = $1.970.688,35 y Diferencia $0,00; una obra con
    stock usado, un pago parcial, comisión 5% y $70.000 de jornales da
    Diferencia $70.000; PDF sin errores. `sync-tests.js` y
    `funciones-tests.js` siguen pasando.
- **Nuevo (15/12): falta justificada en Jornales.** Un cuarto estado de
  día (`justificada`, "Falta justificada", en ámbar) para enfermedad,
  trámite, etc.: no trabaja, así que no suma días ni costo a ninguna obra,
  pero tampoco descuenta (no es "Ausente") y **conserva el presentismo**.
  Solo para trabajadores **mensuales**: a los que cobran por día no se les
  ofrece (cobran solo lo que trabajan).
  - Se marca con el mismo click que el resto: grilla semanal
    (Trabajado → Ausente → Falta justificada → Sin obra), cuadro de
    jornales de la obra (Ausente → Falta justificada → libre) y botón
    "Falta justificada" en la asistencia del día del celular. Al marcarla
    pide un motivo opcional (`motivo` en el día); en la grilla, Cancelar
    la saltea y pasa al estado siguiente (`siguienteEstadoDia`).
  - Columna "Falta justif." en la grilla semanal y "Faltas justif." en el
    historial mensual; el detalle de sueldo muestra una línea informativa
    por quincena con la cantidad y los motivos, sin monto. El motivo se ve
    al pasar el mouse sobre el día.
  - Sin backend: el día viaja en `diasJSON`.
  - Probado en Chromium: ciclo de estados (mensual con motivo, Cancelar,
    por día sin la opción), sin descuento y con presentismo (quincenas
    500.000 / 550.000 con 2 faltas justificadas), columnas, tooltip,
    detalle de sueldo, costo de la obra en $0, cuadro de la obra y
    asistencia del celular (solo el mensual tiene el botón, sin desborde a
    390px). `sync-tests.js` y `funciones-tests.js` siguen pasando.
- **Nuevo (15/12): acceso a la planilla de Tareas.** Se creó un Google
  Sheet aparte, "Aislaciones Quilmes — Tareas" (en el Drive del dueño):
  columnas Tarea, Responsable (lista: Axel, Lauti, Lean, Iara), Detalle,
  Fecha de finalización (solo fechas; se pinta en rojo si venció y no está
  finalizada) y Estado (lista: Sin iniciar / En proceso / Finalizado, con
  colores), con encabezado fijo y filtro. En el sistema, ítem "Tareas ↗"
  al final del menú lateral y en «Más» (celular) que abre esa planilla en
  una pestaña nueva (`TAREAS_SHEET_URL`). El sistema no lee ni escribe
  nada ahí — es solo un acceso directo. Para que el equipo pueda cargar,
  hay que compartir la planilla (con permiso de edición) con cada uno.
  Sin backend. Probado en Chromium: link en el menú (computadora) y en
  «Más» (390px), abre en pestaña nueva sin salir de la app.
  `sync-tests.js` y `funciones-tests.js` siguen pasando.
- **Nuevo (17/12): horas extra con fecha y fechas en el detalle de
  sueldo.** El dueño reportó horas extra hechas en diciembre en una obra
  que empezó en octubre, que se pagaban en octubre: se cargaban como un
  total por obra sin fecha (`jornalesConfig.horasExtra[trabajadorId]`) y se
  atribuían a la quincena del inicio de la obra.
  - Ahora cada carga tiene fecha (`jornalesConfig.horas`: id, trabajadorId,
    fecha, horas, nota — viaja en `jornalesConfigJSON`, sin redeploy) y se
    paga en la quincena de **su** fecha (`horasExtraItems`, que usan
    `horasExtraDelMes` y `desgloseQuincena`). También suma al costo real de
    Mano de obra de la obra.
  - Dónde se cargan: en el cuadro de jornales de la obra, la columna
    "Horas extra" muestra el total y "Cargar / ver" (`openModalHorasObra`:
    lista por fecha con Editar / Eliminar y "+ Cargar horas"); botón
    "+ Horas extra" en Jornales; y sección "Horas extra del mes" en el
    detalle de sueldo (con Editar / Eliminar). Formulario:
    `openModalHoraExtra` / `submitHoraExtra` / `eliminarHoraExtra`. Cambiar
    la obra de una carga la borra de la vieja y la crea con id nuevo en la
    nueva (igual que los bonos).
  - Las horas cargadas antes, sin fecha, no se tocan: siguen contando en la
    quincena del inicio de la obra y aparecen como "Sin fecha" en la lista
    de la obra, donde se pueden editar (bajar el número) o eliminar, para
    recargarlas con su fecha. Si una quincena ya se registró como pagada
    (gasto), ese gasto no cambia.
  - Sincronización: se combinan como los bonos (`unionPorId` con
    `eliminadosLocalmente/editadosLocalmente/vistosEnServidor.horasFecha`).
    "Quitar" un trabajador de la obra y "Eliminar trabajador" borran
    también sus cargas.
  - **Detalle de sueldo (pantalla y PDF):** por quincena, debajo de cada
    línea, las fechas de los días ausentes, las faltas justificadas con
    fecha y motivo, y cada carga de horas extra con fecha, obra, horas,
    nota y monto (y las "sin fecha", indicadas como tales).
  - Probado en Chromium: 10 h sin fecha en una obra de octubre → editar a
    4; cargar 6 h el 16/12 (2ª quincena de diciembre), editarlas a 5 h el
    03/12 (pasan a la 1ª); costo de la obra (4+5) × hora; cargar desde el
    detalle en otra obra con 2,5 h y eliminarla; historial, cuadro de la
    obra, PDF con fechas; Quitar borra las cargas. `sync-tests.js` y
    `funciones-tests.js` siguen pasando.
- **Nuevo (17/12): pago semanal para el personal por día.** En Editar
  trabajador, si es "Por día (en negro)", aparece "Se le paga": Por
  quincena (como siempre) o Por semana (`esPagoSemanal`). Se guarda como
  `valores.pagoSemanal = 1` dentro del mismo `configJSON` que el backend ya
  conserva — sin redeploy. Solo cambia el detalle de sueldo (pantalla y
  PDF): semana a semana, de lunes a domingo, recortando la primera y la
  última al mes (`semanasDelMes`, `desgloseSemanas`, `desgloseSemanalHtml`).
  Días, horas extra y viaje van por su fecha; bonos y adelantos de ese mes
  por su fecha (si su fecha es de otro mes, a la primera semana de la
  quincena elegida al cargarlos). Si los adelantos superan una semana,
  queda en $0. La tabla general de Jornales y las filas de quincena de
  Costos fijos siguen por quincena. Probado en Chromium: alta y edición
  desde el formulario, 5 semanas de diciembre con primera y última
  parciales, días/horas/viaje/bono/adelanto en su semana, total del mes =
  1ª + 2ª quincena, volver a quincenal. `sync-tests.js` y
  `funciones-tests.js` siguen pasando.
- **Nuevo (17/12): obra — estado de resultados sin IVA, cuadro de IVA,
  retenciones, percepciones e impuestos editables.** El dueño reportó la
  X-790 "dando mal por la diferencia del IVA". Diagnóstico con los datos
  reales: (1) "Presupuestado vs. real" comparaba el presupuesto (sin IVA)
  contra cobrado con IVA − costos con IVA; (2) el IIBB de la obra real se
  calculaba 100 veces más chico (`iibbPct` se guarda como fracción, 0,05 =
  5%, y se volvía a dividir por 100), así que la ganancia a repartir y lo de
  cada socio/AQ estaban inflados en todas las obras; (3) el impuesto a los
  débitos y créditos no se descontaba nunca; (4) un cobro con retenciones
  figuraba como "cobrado de menos". Aparte: la cuenta que hacían en Excel
  restaba el IVA neto (débito − crédito) y además los materiales sin IVA,
  contando dos veces el IVA de las compras (~$497.574 de más en la X-790).
  - **Estado de resultados** (reemplaza "Presupuestado vs. real — detalle"):
    Ventas netas sin IVA → costos por categoría sin IVA → Margen bruto →
    IIBB → Imp. débitos y créditos → Comisión → Ganancia neta a repartir y
    socios/AQ. Columnas Presupuestado / Real / Diferencia $ / Dif. %, en
    verde o rojo según convenga. Todo sale de `obraEstadoResultados(o)`
    (`obraDistribucionGanancia` quedó como alias, la usa la Planilla).
    Ventas = lo cobrado incluidas las retenciones (`obraCobradoCancelado`)
    ÷ (1 + IVA del presupuesto). Costos = `real` menos IVA y percepciones de
    los gastos (`obraRealSinIvaPorCat`). Presupuestado: IIBB = (costos +
    beneficio) × alícuota y débitos/créditos = eso × (1 + IVA) × %, igual
    que el armador (suman el "Impuestos" del presupuesto).
  - **IIBB y débitos/créditos editables por obra** (link "Editar", como la
    comisión): otro % o monto fijo, en `o.impuestosReal = {iibb, debCred}`
    (`openModalImpuestoObra`). Por defecto, la alícuota del presupuesto de
    la obra (3% / 0,6% si no tiene). Débitos y créditos: % sobre los
    cobros y pagos realizados de la obra que no fueron en efectivo.
  - **Cuadro de IVA** (debajo): IVA débito de lo cobrado − crédito de los
    gastos de la obra − retenciones de IVA de los cobros − percepciones de
    IVA de las compras = saldo a pagar (o a favor); mismo esquema para IIBB
    y, si hay, retenciones de Ganancias (`obraCuadroIva`).
  - **Retenciones en cada cobro** (IIBB, IVA, Ganancias — `retenciones`
    dentro de `ingresosListJSON`, sin redeploy): el monto sigue siendo lo
    que entró al banco (caja y Resultados del mes no cambian); la tabla de
    cobros muestra Entró / Retenciones / Total cancelado.
  - **Percepciones en cada gasto** (`percepcionIva`, `percepcionIibb` en el
    formulario de Registrar gasto): suman al total de la factura (`monto`)
    pero no al costo; `pagoIvaMonto` las descuenta antes de sacar el IVA.
  - **Planilla de Pagos**: IVA e IIBB a pagar = saldos del cuadro de IVA
    (si dan a favor, 0); el disponible descuenta el imp. débitos y
    créditos. La Diferencia sigue siendo lo que queda para jornales (menos
    las retenciones de Ganancias, que no entraron al banco).
  - Costos por categoría, desvío de costos (Obras, Dashboard), "obras
    excedidas" y el desvío del Resumen anual comparan contra el presupuesto
    con el costo **sin IVA**. Los Resultados del mes y el Reporte de IVA
    general no cambiaron (el dueño los quiere ver aparte).
  - Armador de presupuesto: Buenos Aires pasó a 3% (y es la opción por
    defecto). Bug encontrado: al reabrir un presupuesto, el selector de IIBB
    no se cargaba con lo guardado y al volver a guardar lo cambiaba solo;
    ahora se carga (`setIibbPresupuesto`), agregando la alícuota vieja a la
    lista si ya no está (ej. el 5% de BA de antes).
  - En la X-790 hay que corregir a mano el cobro (13.798.271,89 + 481.102,82
    de retenciones por tipo), cargar la comisión de $1.000.000 con
    "Editar" y el IIBB al 3%.
  - **Requiere redeploy** (checklist arriba). Hasta entonces se pierden al
    recargar el IIBB/débitos-créditos editados y las percepciones; las
    retenciones de los cobros sí quedan.
  - Probado (`tests/sincronizacion/iva-tests.js`, con los números de la
    X-790 contra el backend simulado): ventas 11.801.136,12, costos
    5.689.399,34, IIBB 3% 354.034,08, débitos/créditos 119.911,47, comisión
    1.000.000, ganancia 4.637.791,23; presupuestado cierra con el armador;
    cuadro de IVA y Planilla; gasto con percepciones; persistencia y otra
    pestaña; reabrir el presupuesto conserva el 5%. A 390px sin desborde.
    `sync-tests.js` y `funciones-tests.js` siguen pasando.
- **Nuevo (17/12): Resultados y Resumen anual con la misma lógica que la
  obra.** Antes el "Resultado del mes" era cobros con IVA − pagos con IVA
  (el IVA quedaba adentro y no se contaban IIBB ni débitos/créditos), y el
  reporte de IVA suponía siempre 21% sin retenciones ni percepciones.
  - **Resultados (mes)**, en cuatro cuadros, solo con el mes elegido (a
    pedido del dueño: para comparar meses está el Resumen anual):
    1. **Estado de resultados** (sin IVA, por fecha de cobro y de pago):
       Ventas totales (con IVA) − IVA débito = Ventas netas − costo de las
       obras (gastos de obra sin IVA ni percepciones + stock usado + sueldos
       y jornales) = Margen bruto − gastos fijos − gastos variables − IIBB
       (alícuota de cada obra, `obraIibbRatio`) − imp. débitos y créditos =
       Resultado antes de Ganancias − **Impuesto a las ganancias
       (estimado)** = Resultado neto. Las compras de stock no son costo
       (pasan a costo al usarse) y los pagos de impuestos tampoco.
    2. **Flujo de fondos** (con IVA): cobros por medio de pago; salidas por
       tipo (obra, sueldos, fijos, variables, stock, impuestos pagados); flujo
       neto (= el "resultado" de antes, `computeMesResultado`, que se
       mantiene); aportes a FIMA como informativo.
    3. **IVA y otros impuestos**: IVA débito − crédito (por fecha de factura,
       `pagoFechaFiscal`) − retenciones − percepciones = saldo; IIBB −
       retenciones − percepciones; Ganancias estimado − retenciones;
       débitos/créditos; y los pagos hechos a AFIP/ARBA.
    4. **Indicadores**: margen bruto y neto, gastos fijos/ventas, punto de
       equilibrio, por cobrar, por pagar del mes, obras excedidas.
    Las listas de antes (cobros, egresos, gráfico, aportes, pendientes,
    facturas de IVA) quedan plegadas en "Ver detalle del mes". PDF del mes
    con los cuatro cuadros (`imprimirResultadosMes`).
  - **Resumen anual**: los mismos cuatro cuadros con los 12 meses, el total
    del año (= suma de los meses, `sumarEstados` + `derivarEstado`) y el año
    anterior con su variación; gráfico de ventas netas vs. costos y gastos;
    "Obras del año" con el estado de resultados de cada obra (ventas
    totales, ventas netas, costos sin IVA, ganancia neta, margen, desvío);
    PDF con la misma estructura.
  - **Obra**: el estado de resultados suma arriba Ventas totales (con IVA) y
    − IVA débito antes de Ventas netas. La ganancia a repartir sigue siendo
    antes de Ganancias (es un impuesto de la empresa, se estima en
    Resultados).
  - **"⚙ Alícuotas"** en Resultados: Ganancias (35% por defecto) y débitos y
    créditos (0,6%) — `datosEmpresa.impuestosConfig`. El de Ganancias se
    estima sobre el resultado antes de Ganancias; un mes en pérdida lo
    descuenta (así el año cierra con la suma de los meses).
  - **Categorías nuevas de gasto fijo** para lo que se le paga a AFIP/ARBA:
    "Pago de IVA (AFIP)", "Pago de IIBB (ARBA)", "Pago de Ganancias /
    anticipos" — salen en el flujo y en el cuadro de impuestos, no en el
    estado de resultados (si se cargaran como gasto fijo común se contarían
    dos veces). La categoría vieja "Impuestos" pasó a llamarse "Otros
    impuestos y tasas" y sigue siendo gasto. Ojo: si el impuesto a los
    débitos y créditos del banco ya se carga como gasto, se cuenta dos veces.
  - **Requiere redeploy** (`impuestosConfigJSON`, checklist arriba). Hasta
    entonces las alícuotas editadas vuelven a 35% / 0,6% al recargar; todo
    lo demás funciona sin redeploy.
  - Probado (`tests/sincronizacion/resultados-tests.js`): un mes armado a
    mano con cobros con retenciones, gastos con IVA y percepción, stock
    usado, sueldo, alquiler, compra de stock y pago de IVA da exactamente
    las ventas, costos, IIBB, débitos/créditos, Ganancias, resultado, flujo
    (= al de antes), saldos de IVA/IIBB e indicadores esperados; pantalla,
    PDFs, alícuota guardada y leída por otra pestaña; total anual = suma de
    los meses; a 390px sin desborde. `sync-tests.js`, `funciones-tests.js`
    (ajustado: el detalle de egresos ahora está plegado) e `iva-tests.js`
    siguen pasando.
- **Nuevo (17/12): percepciones de Ganancias en los gastos.** Tercer campo
  "Percepción de Ganancias en la factura" en Registrar gasto
  (`percepcionGanancias`), igual que las de IVA e IIBB: suma al total de la
  factura (`monto`) pero no al costo (`pagoPercepciones`). Se descuenta de
  "Ganancias a pagar (estimado)" en Resultados / Resumen anual y aparece en
  el cuadro de IVA de la obra (sección Ganancias, a cuenta del impuesto de
  la empresa). Viaja dentro de `percepcionesJSON` (mismo redeploy
  pendiente). Probado en `iva-tests.js` (formulario, cuadro de la obra,
  guardado) y `resultados-tests.js` (se descuenta de Ganancias a pagar).
- **Cambio (18/12): la Planilla de Pagos aclara la diferencia por
  retenciones/percepciones de Ganancias.** En la X-790 (sin jornales) la
  Diferencia daba −250.921,76 y no se entendía: es la retención de Ganancias
  del cobro, que no entró al banco pero queda a cuenta del impuesto de la
  empresa. Cuando hay retenciones o percepciones de Ganancias, debajo de la
  Diferencia (pantalla y PDF) se desglosa: "Queda para los jornales de la
  obra" (`paraJornales`) − retenciones − percepciones de Ganancias
  (`ganACuenta`), con una nota que explica que no son una pérdida y se
  descuentan en Resultados. El cálculo y el reparto no cambian. Probado en
  `iva-tests.js`.
- **Nuevo (18/12): Pagos del viernes.** Los pagos se hacen los viernes y
  el cliente imprime una hoja para ese día. Pestaña nueva en Pagos
  ("Pagos del viernes", `pagosFilter:'viernes'`), aprobada sobre una demo
  (`demo-plan-pagos-viernes.html`, después borrada):
  - Fecha (por defecto el viernes de esta semana, o hoy si es viernes).
  - **Saldos al iniciar el día**, por cuenta: Banco (transferencias y
    eCheq), Efectivo, FIMA Costos Fijos / Jornales / Obras (+ cualquier
    otra cuenta que use un pago ese día) y dos **cuentas libres** con
    nombre opcional. Se cargan a mano y **no se guardan** (viven en
    `pvState`, en memoria de la pestaña). Un saldo vacío sale en el PDF
    como una línea para completar a mano.
  - **Pagos del día** (`pagosDelViernes`): solo los que tienen fecha de
    ese día — un pago realizado o programado con esa fecha
    (`pagosRealizados[].fecha`), o el saldo de un gasto pendiente/parcial
    cuyo `fechaPago` es ese día. Nada sin fecha, de otro día ni vencido.
    Se arma siempre en el momento desde `state.pagos`, así que si se edita
    un pago y se le pone esa fecha, aparece al volver a abrir. Divididos
    en Costos fijos / Pagos de obra / Gastos variables / Compras de stock
    y agrupados por proveedor (o uno por línea), con obra, factura/OC,
    estado y cuenta de la que sale (`pvCuentaDe`: Efectivo → Efectivo,
    FIMA → su fondo, "A definir" → "Medio a definir", el resto → Banco).
  - **OC sin comprar** (pendientes/autorizadas): no tienen fecha, así que
    no entran solas; se pueden tildar a mano (destildadas por defecto,
    con la cuenta de la que sale). Las compradas entran por la fecha de
    su pago.
  - **Saldos al final del día** por cuenta (inicio − pagos del día) y
    **PDF** (`imprimirPagosViernes`) de ese único día con firmas
    Preparó / Tesorería / Aprobó.
  - Sin backend ni cambios al guardado.
  - Probado (`tests/sincronizacion/viernes-tests.js`): entran el
    pendiente, el programado y el de FIMA con esa fecha y no el sin
    fecha, el de otro día, el vencido ni la OC sin tildar; agrupado por
    proveedor; saldos y líneas en blanco; lo tipeado no se pierde al
    refrescarse la pantalla; un gasto editado con esa fecha aparece (y
    sigue al recargar en otra pestaña); OC tildada; cuenta libre; PDF;
    los saldos no llegan a la planilla; a 390px sin desborde.
- **Nuevo (21/12): bancos en los pagos y cargas sociales (F931 + fondo de
  desempleo) por trabajador.** Aprobado por el dueño sobre una propuesta:
  - **Bancos:** el medio "Transferencia" pasó a ser **Transferencia Galicia**
    / **Transferencia BBVA** (`BANCOS`, `MEDIOS_PAGO`, mismo campo
    `formaPago`, sin redeploy). **eCheq se sacó** como medio (sale del saldo
    de esas mismas cuentas). Los pagos viejos con "Transferencia" o "eCheq"
    sin banco no se tocan: en los formularios aparecen como "(sin banco)"
    (`opcionesMedioPago` agrega el valor viejo para que editar el gasto sin
    tocar el medio no lo cambie ni arme un compromiso de pago) y en la hoja
    del viernes van a "Banco sin especificar". Cobros sin cambios.
  - **Pagos del viernes:** cuentas Banco Galicia, Banco BBVA, Efectivo, los
    fondos FIMA y las 2 libres. Para que quien paga no tenga que entrar a
    cada gasto, en pantalla (no en el PDF) la columna "Sale de" es un
    selector que guarda la cuenta en el pago (`pvSetCuenta`), con la
    sugerencia "<cuenta>, como la última vez" según el proveedor
    (`pvUltimaCuentaProveedor`), y "✓ Marcar pagado" (`pvMarcarPagado`) para
    un pendiente o programado de ese día si la fecha ya llegó (descuenta caja
    o fondo como "Registrar pago →"). Un pago ya hecho solo cambia entre
    bancos y efectivo (salen de la misma caja, no se mueve plata); si salió
    de FIMA o hay que pasarlo a FIMA, se corrige desde el gasto.
  - **F931 y fondo de desempleo:** en Editar trabajador (solo mensuales, en
    blanco) dos montos **mensuales** (`valores.f931`,
    `valores.fondoDesempleo`, dentro de `configJSON` — sin redeploy). A cada
    obra se le imputa monto × días trabajados en esa obra ÷ días trabajados
    en todas las obras ese mes (`obraCargasSocialesReal`); suma al costo real
    de Mano de obra, y el estado de resultados de la obra muestra la línea
    "incluye cargas sociales" contra las "Cargas sociales" del presupuesto. Un
    mes sin días en obras no se imputa a ninguna: queda como gasto general.
  - **Planilla de Pagos** (pantalla y PDF): sección "Cargas sociales a
    apartar" (F931 y fondo de la obra), que suma al total a apartar — la
    Diferencia sigue siendo solo lo de jornales.
  - **Costos fijos:** grupo "Cargas sociales (F931 / fondo de desempleo)"
    con dos filas automáticas con el total calculado del mes; al tocarlas se
    registra el gasto fijo (`categoria:'cargasSociales'`, `costoFijoId:
    'cargas-f931'|'cargas-fondoDesempleo'` + `periodo`, en `vinculoJSON`),
    igual que las quincenas (`openModalPagoCarga`). En Resultados cuenta con
    los sueldos ("Sueldos, jornales y cargas sociales"). Ojo: no cargarlas
    además como gasto fijo a mano. Cambiar el monto de una persona recalcula
    lo que se muestra de meses anteriores; lo ya registrado no cambia.
  - Probado (`tests/sincronizacion/bancos-cargas-tests.js`, 34 pruebas):
    opciones de medio, cuentas de la hoja, sugerencia, elegir cuenta y
    marcar pagado (caja y registro), cambio de cuenta de un pago ya hecho
    sin mover plata, FIMA no editable, saldos por banco, PDF sin selectores,
    gasto viejo con eCheq que no cambia al editar, 390px; F931/fondo en el
    formulario (ocultos para por día) y guardados, reparto 15/5 días entre
    dos obras, costo de mano de obra, estado de resultados, Planilla y PDF,
    filas de Costos fijos, registro y quita del pago, Resultados y otra
    pestaña. Las demás suites siguen pasando (ajustadas a los medios nuevos).
- **Cambio (21/12): Pagos reorganizado para el tesorero.** A pedido del
  dueño ("al tesorero le cuesta entender qué tipo de pago está en cada
  lugar"), después de una revisión general de la app:
  - **Nombres claros:** "Cargar gasto" es registrar lo que se debe (una
    factura, un gasto); "Pagar" es la salida de la plata (antes "Registrar
    pago →"); "Pagar al proveedor" en el detalle de proveedor.
  - **Pestañas:** A pagar (por defecto) · Pagos del viernes · Historial ·
    Costos fijos (grilla) · Proveedores. En A pagar e Historial hay filtros
    por tipo (`pagosTipoFilter`: gastos de obra, costos fijos, gastos
    variables / otros, compras de stock) y por categoría. "+ Cargar gasto"
    abre el formulario del tipo filtrado. La lista de "Ingresos a FIMA" se
    sacó de Pagos (está en FIMA → Movimientos).
  - **A pagar** (`renderPagosAPagar`): todo lo que tiene saldo, agrupado en
    Vencidos sin pagar · Este viernes · Próximos viernes · Sin fecha de pago
    (`grupoAPagar`), con subtotal por grupo, de dónde sale y botones Pagar,
    "Pasar al viernes dd/mm" (`programarParaViernes`: le pone la fecha de
    ese viernes y lo deja programado) y Editar.
  - **"Sale de" en un solo selector** (`salidaFieldHtml`): A definir, Banco
    Galicia, Banco BBVA, Efectivo y cada fondo FIMA (`FIMA|<fondo>`), en
    vez de medio + fondo por separado. Escribe en los mismos campos ocultos
    `f-forma` / `f-fondo`, así que el guardado no cambió. Lo usan Cargar
    gasto, Pagar, Pagar al proveedor, compra de stock, OC comprada, celdas
    de Costos fijos, quincenas, cargas sociales y adelantos.
  - **Formulario corto de Cargar gasto:** tipo, obra, categoría, detalle,
    proveedor, factura, importe sin IVA y "La factura tiene IVA"; lo demás
    (cantidad, fecha de factura, percepciones, Nº de OC) queda plegado en
    "+ Más datos de la factura" (se abre solo al editar un gasto que los
    tenga). Arreglado el desborde del formulario (campos más anchos que el
    recuadro).
  - **Pendiente (acordado con el dueño):** saldos por cuenta (Galicia, BBVA,
    efectivo) — hoy la caja sigue siendo un solo número.
  - Sin backend ni cambios al guardado.
  - Probado (`tests/sincronizacion/tesorero-tests.js`, 28 pruebas):
    pestañas, grupos de A pagar, filtros, pasar al viernes, pagar desde BBVA
    y desde FIMA Obras, historial, PDF, formulario corto sin desborde, uso
    de stock, 390px. Las demás suites siguen pasando (ajustadas al selector
    "Sale de" y a las pestañas nuevas).
- **Nuevo (22/12): vacaciones en Jornales.** Un quinto estado de día
  (`vacaciones`, en azul — `--vac`), que se carga **solo por rango desde
  Jornales** (botón "+ Vacaciones" o link "Vacaciones" en el historial:
  trabajador, desde, hasta y nota opcional), nunca con un click en un día.
  - Los días se guardan como cualquier otro día de jornales
    (`{estado:'vacaciones', obraId:null, motivo: nota}` en `diasJSON`, con
    `marcarEditadoDia`) — sin redeploy ni cambios al guardado. Los períodos
    se arman juntando días seguidos (`periodosVacaciones`,
    `vacacionesQueIncluyen`); en el formulario se listan con Editar (cambiar
    fechas, cortar antes: los días que salen del rango quedan libres) y
    Quitar. Si el rango pisa días ya cargados (trabajado, ausente, falta
    justificada) avisa cuáles antes de reemplazarlos.
  - **Bloqueo:** en la grilla semanal, en el cuadro de jornales de cada obra
    y en la asistencia del celular esos días no se pueden cambiar (avisa
    "se cambia desde Jornales → + Vacaciones"); en el celular la tarjeta
    muestra "De vacaciones hasta dd/mm" sin botones. La grilla, el cuadro de
    la obra y el selector "Asignar trabajador" marcan a quien está de
    vacaciones hoy.
  - **Sueldo:** el mensual (en blanco) cobra su sueldo normal y conserva el
    presentismo (no es ausencia); el personal por día (en negro) no tiene
    vacaciones pagas — esos días no se cobran. No suman costo a ninguna
    obra. Columna "Vacac." en la grilla, "Vacaciones" en el historial,
    leyenda de colores debajo de la grilla, y línea con las fechas en el
    detalle de sueldo (quincenal y semanal, pantalla y PDF).
  - Probado (`tests/sincronizacion/vacaciones-tests.js`, 27 pruebas): alta
    con aviso de día pisado, sueldo y presentismo del mensual sin cambios,
    por día sin pagar, color y bloqueo en grilla / obra / asistencia,
    historial, detalle (quincenal y semanal), editar cortando antes,
    vacaciones en curso, guardado en la planilla y otra pestaña, celular a
    390px y quitar. Las demás suites siguen pasando.
- **Cambio (28/12): vuelven las tarjetas de arriba en Resultados.** A pedido
  del dueño, la fila de arriba (que desde el 17/12 mostraba ventas netas,
  resultado neto, flujo neto y saldo de IVA) vuelve a mostrar la plata real
  del mes, con IVA (`tarjetasMes`): **Ingresos del mes** (cobros), **Egresos
  del mes** (pagos y jornales pagados, sin pendientes), **Saldo del mes**
  (ingresos − egresos, con la diferencia contra el mes anterior — los mismos
  números de `computeMesResultado`) y **Pagos pendientes**: el saldo de
  todas las facturas sin pagar, sin importar su fecha, con la cantidad de
  facturas como nota. Ventas netas, resultado neto y saldo de IVA pasaron a
  "4. Indicadores"; el flujo neto se sacó de las tarjetas (es el saldo del
  mes y sigue en el cuadro de flujo). El PDF del mes muestra esos números en
  el encabezado. Solo de pantalla, sin backend. Probado en
  `resultados-tests.js`; las demás suites siguen pasando.
- **Nuevo (29/12): importar pagos desde Excel (planilla de Xubio) y saldo a
  favor con proveedores.** El tesorero carga los pagos de la semana todos
  juntos con la misma planilla que usa para Xubio.
  - **Pagos → "⬇ Plantilla de pagos"** descarga la planilla vacía (hoja
    `Pagos`, columnas de Xubio en el mismo orden: Fecha, Nombre del
    proveedor, Número de pago, Cuenta contable, Importe, Retención, Número de
    comprobante, Importe ISAR, Importe retenido, Observaciones,
    **Aplicación/Nro de factura** y al final **IVA**: "Más IVA" = en blanco,
    "Sin IVA" = en negro o costo fijo, informativo). **"⬆ Importar pagos"**
    la sube (SheetJS, el mismo lector que ya usaba la importación de
    presupuestos).
  - Cada fila se aplica a un gasto **ya cargado** (`impBuscarGasto`): por
    número de factura (se comparan los grupos de números sin ceros adelante:
    "A-00003-00012345" = "0003-00012345") o, sin factura (costos fijos,
    pagos en negro), entre los gastos con saldo cuyo proveedor o concepto
    coincide con el nombre de la fila — si hay uno con el mismo importe o uno
    solo, lo toma; si no, se elige a mano tipeando. La "Cuenta contable" pasa
    a "Sale de" (`impCuentaASalida`: Galicia, BBVA/Francés, Caja/Efectivo,
    FIMA + fondo, "Saldo a favor"); si no se reconoce (ej. Mercado Pago), se
    elige en la vista previa.
  - **Vista previa** (`impAbrirVistaPrevia`): una fila por pago con cuenta y
    gasto editables; en rojo lo que no se puede registrar (sin fecha o fecha
    inválida, importe, cuenta, gasto, saldo a favor insuficiente) y el botón
    queda bloqueado hasta corregir o destildar; en ámbar los avisos (fecha
    futura → programado, pago de más → saldo a favor, planilla ya subida:
    mismo gasto, fecha e importe, viene destildada). Se valida en orden
    (`impValidar`), así dos filas del mismo gasto o proveedor se descuentan
    una tras otra.
  - **Registro** (`impRegistrar`): igual que "Pagar" — descuenta caja o el
    fondo FIMA, fecha futura → programado, reemplaza un compromiso viejo sin
    aplicar. Guarda en el pago el número de pago y, como nota, observaciones
    y retención (las hace el fisco: no cambian montos).
  - **Saldo a favor:** si se paga más que el saldo de la factura, el
    excedente queda en el mismo gasto como pago con `aFavor:true` (salió
    plata, pero no cancela la factura ni es costo: `pagoMontoPagado` y el
    costo del estado de resultados lo dejan afuera; el flujo, los egresos del
    mes y la caja sí lo cuentan). Se usa pagando otra factura del proveedor
    con "Saldo a favor del proveedor" en "Pagar" (o la cuenta "Saldo a favor"
    en la planilla): pago con `deSaldoAFavor:true` — cancela la factura y es
    costo, pero no mueve plata (fuera del flujo, egresos, imp. débitos y
    créditos, hoja del viernes, y revertir/eliminar no devuelve nada a la
    caja). El saldo de cada proveedor se calcula siempre de esas marcas
    (`saldoAFavorProveedor`), no es un contador; se ve en la lista y el
    detalle de Proveedores. Un gasto sin proveedor no puede dejar saldo a
    favor.
  - Sin backend: las marcas viajan dentro de los pagos realizados del gasto,
    que el backend ya guarda.
  - Probado (`tests/sincronizacion/importar-pagos-tests.js`, 37 pruebas;
    necesita `npm i -g xlsx@0.18.5`): plantilla vacía, búsqueda por factura,
    por concepto y por importe, cuenta no reconocida, fecha inválida, botón
    bloqueado, corregir/destildar/elegir a mano, registro (caja, FIMA,
    pagado), saldo a favor y nota, Proveedores, Resultados (flujo vs. costo),
    guardado, planilla subida dos veces, pagar con saldo a favor (sin mover
    caja, no más de lo que hay), importar con saldo a favor sin saldo, fecha
    futura programada, otra pestaña y 390px. Las demás suites siguen
    pasando.
- **Cambio (29/12): presentismo por trabajador y cambio a mano por mes.** La
  persona de jornales lo cargaba a mano como bono (que obliga a elegir una
  obra y le carga el costo). La app ya lo calculaba solo, pero el monto
  general de "⚙ Valores de jornales" nunca se había cargado ($0 en la
  planilla), así que nunca se sumaba.
  - **Monto de cada persona** en Editar trabajador, junto al sueldo:
    "Presentismo mensual ($)" (`valores.presentismo`, solo mensuales; vacío =
    no cobra). Se sacó el presentismo de "⚙ Valores de jornales" (ahí quedan
    las faltas permitidas, para todos) y de "Valores propios". Un monto
    general viejo, si lo hubiera, ya no se usa. El personal por día sigue sin
    presentismo.
  - **Automático:** en la 2ª quincena, a quien tiene monto y no faltó más que
    lo permitido (las faltas justificadas y las vacaciones no cuentan).
  - **Cambio a mano por mes** (columna "Presentismo" del historial de
    Jornales → "Cambiar", `openModalPresentismo`): Automático (explica si le
    corresponde y por qué) / Pagar este mes (con su monto propuesto, editable)
    / No pagar este mes. Se guarda en `valores.presentismoMes[mes]`; volver a
    Automático lo borra. Editar el trabajador lo conserva.
  - Todo pasa por `presentismoDelMes(t, mes)`, que usa `desgloseQuincena`:
    suma a la 2ª quincena, al detalle de sueldo (pantalla y PDF, con "cargado
    a mano" / "no se paga (elegido a mano)") y a la fila de jornales de
    Costos fijos. No se carga a ninguna obra.
  - Sin redeploy: viaja en `configJSON` del trabajador. Ojo: si ya se
    cargaron presentismos como bono, hay que borrarlos (se pagarían dos
    veces).
  - Probado (`tests/sincronizacion/presentismo-tests.js`, 24 pruebas): sin
    monto no cobra, campo en el formulario (oculto para por día), automático
    con y sin faltas, columna e historial, Pagar a mano aunque faltó, solo
    ese mes, No pagar, detalle de sueldo, total de la 2ª quincena, editar el
    trabajador lo conserva, volver a Automático, no suma a la obra, guardado,
    otra pestaña y 390px. Las demás suites siguen pasando (`funciones` y
    `vacaciones` ajustadas al presentismo por persona).
- **Cambio (30/12): etapa 1 de la reunión con el dueño.** Aprobado sobre una
  propuesta en 3 etapas (la 2 y la 3 quedan para después).
  - **Jornales:** la columna de nombres queda fija al deslizar de costado
    (clase `tabla-jornales`) en la grilla semanal, el historial mensual y el
    cuadro de jornales de cada obra, también en la computadora.
  - **Recibos del personal por día (en negro)** (`reciboNegroHtml`,
    `imprimirRecibosNegro`): uno por persona y quincena, **sin logo, sin datos
    de la empresa y sin el pie del sistema** (`abrirVentanaImpresion(..., {sinPie:true})`),
    para reemplazar el talonario: período, días × valor, horas extra, viaje,
    bonos, − adelantos, total recibido, y líneas de fecha / firma /
    aclaración. Botones "🧾 Recibos 1ª / 2ª quincena" en el historial de
    Jornales (todos los de la quincena con algo para cobrar, uno debajo del
    otro) y link "Recibo 1ª / 2ª" por persona.
  - **Pagos del viernes:** se sacaron las dos cuentas libres. El PDF lleva
    solo el logo (`printHeaderHtml(..., {soloLogo:true})`, sin pie). Los
    saldos al iniciar el día **se guardan por fecha** al salir del campo
    (`pvGuardarSaldos`, últimas 12 fechas) en `datosEmpresa.saldosViernes` —
    los ve todo el equipo — y se copian en el dispositivo (`localStorage`,
    `aq-saldos-viernes`); al cambiar de fecha se cargan los de ese día.
    **Requiere redeploy** (`saldosViernesJSON`, checklist arriba): hasta
    entonces solo quedan en cada dispositivo.
  - **Presupuesto:** el descuento se ve en negrita, aclarando que sale de la
    ganancia (el beneficio baja de X a Y), y abajo "Beneficio − Descuento =
    Ganancia neta a repartir". El cálculo no cambió (sobre el subtotal sin
    IVA, antes de comisión e IVA).
  - **Impuesto a las ganancias en la obra:** el estado de resultados de la
    obra suma "Ganancia antes de Ganancias − Impuesto a las ganancias
    (estimado, alícuota de Resultados → ⚙ Alícuotas, 35%) = Ganancia neta a
    repartir" (`gananciaAntesGanancias`, `gananciasEst`), también en el
    presupuestado. **El reparto a socios y AQ ahora es después de
    Ganancias** (antes era antes), así que los montos de cada socio bajan.
    "Obras del año" del Resumen anual sigue mostrando la ganancia antes de
    Ganancias (ahí el impuesto se estima para toda la empresa).
  - **Planilla de Pagos** (pantalla y PDF): arriba "Importe de la obra" —
    importe facturado con IVA, en pesos y en dólares (cotización del
    presupuesto) — y las retenciones de los cobros por impuesto. En impuestos
    a pagar, "Impuesto a las ganancias (estimado)" = estimado − retenciones y
    percepciones de Ganancias ya a cuenta (`gananciasApartar`); suma al total
    a apartar, así que la Diferencia sigue siendo justo lo de jornales (el
    desglose de retenciones de Ganancias solo aparece si superan lo estimado,
    `ganExceso`). **Fondo de emergencia** = 10% de la parte de AQ
    (`FONDO_EMERGENCIA_PCT`): sale de la parte de AQ (no cambia el total).
  - Sin cambios al guardado.
  - Probado (`tests/sincronizacion/etapa1-tests.js`, 23 pruebas): columna
    fija en la computadora, recibos (solo por día, uno por persona, 3 días ×
    40.000 − adelanto, sin datos de la empresa, 2ª quincena), descuento,
    Ganancias en el estado de resultados (real y presupuestado), Planilla
    (facturado y US$, retenciones, Ganancias a apartar, fondo de emergencia,
    diferencia = jornales), PDF y 390px. `viernes-tests.js` (sin cuentas
    libres, saldo recordado por fecha, guardado y visto por otra pestaña, PDF
    sin datos de la empresa) e `iva-tests.js` (ganancia antes/después de
    Ganancias, Diferencia de la X-790) ajustadas; las demás siguen pasando.
- **Nuevo (30/12): etapa 2 de la reunión con el dueño — Ganancias en el
  precio, presupuesto para el cliente y remito de finalización.**
  - **Ganancias sumado al precio** (armador): campo "Impuesto a las ganancias
    (%)" (35% por defecto, de ⚙ Alícuotas; `presupuestoDetalle.gananciasPct`).
    Va dentro de Impuestos como beneficio × t / (1 − t), así que pagado el
    impuesto a repartir queda el beneficio cargado. El resumen muestra
    Beneficio + Ganancias − Descuento = ganancia antes de Ganancias −
    impuesto = ganancia neta a repartir. Se guarda en `presupuestoResumen`
    (`ganancias`, `gananciaAntesGanancias`, `gananciasEst`) y el
    presupuestado del estado de resultados de la obra lo usa (cierra con el
    armador). Los presupuestos viejos se reabren con 0% para no cambiarles el
    precio sin querer. Las retenciones de Ganancias al cobrar ya se
    descuentan en la Planilla (Ganancias a apartar = estimado − ya retenido).
  - **Presupuesto para el cliente** (botón al final del armador y
    "📄 Presupuesto para cliente" en la obra; vista `prescliente`): ítems con
    el nombre que ve el cliente (artículo, descripción, cantidad, precio de
    referencia), que arrancan copiados de los materiales y se renombran,
    agregan, ordenan o quitan. Los precios se calculan solos (`pcLineas`):
    cada renglón pesa según precio de referencia × cantidad y se escala para
    sumar el presupuesto sin IVA (logística, estadía, mano de obra, beneficio,
    impuestos y comisión quedan repartidos adentro; con descuento sale la
    columna % Dto.). Datos del cliente (razón social, domicilio, CUIT,
    condición de IVA), número, fecha, vencimiento, moneda y un recuadro libre
    de observaciones y condiciones. Una obra nueva arranca con los datos del
    último presupuesto del mismo cliente y las últimas observaciones. PDF con
    el formato del de Xubio (sin la marca de Xubio): marca de agua BORRADOR si
    la obra no está aceptada / en curso / finalizada. Se guarda en
    `presupuestoDetalle.clientePres` (desde el armador, con "Guardar
    presupuesto"; desde la obra, con su botón "Guardar"). Cambiar los costos
    después no pierde los nombres: solo se reajustan los precios.
  - **Remito de finalización** ("🧾 Remito de finalización" en la obra,
    `openModalRemito`): número (el primero a mano siguiendo Xubio; después
    propone el siguiente), fecha, datos del cliente, purchase order, ítems sin
    precio (del presupuesto para el cliente) y observaciones ("FINALIZACIÓN DE
    SERVICIOS… SEGÚN: PRESUPUESTO X-…"). PDF con la X de "Documento no válido
    como factura", "Recibí conforme", firma y aclaración. Se guarda en
    `presupuestoDetalle.remito`.
  - **Datos de la empresa:** Ing. Brutos e Inicio de actividades
    (`ingBrutos`, `inicioActividades`). **Requiere redeploy** (checklist
    arriba); hasta entonces se pierden al recargar. Lo demás viaja dentro de
    `presupuestoDetalleJSON`, sin redeploy.
  - Probado (`tests/sincronizacion/etapa2-tests.js`, 33 pruebas): Ganancias
    35/65 y con 0%, presupuesto que suma el total sin IVA, solo ítems
    renombrados, BORRADOR, % Dto., guardado y otra pestaña, datos del mismo
    cliente, remito (número siguiente, sin precios, PO), datos de la empresa y
    390px. Las demás suites siguen pasando (`etapa1` ajustada: la ganancia
    neta ahora es después de Ganancias).
- **Nuevo (30/12): etapa 3 de la reunión con el dueño — facturas en los
  gastos, presupuesto y remito en el Drive de la obra, y eCheq a 30 días.**
  - **Factura adjunta en cada gasto:** campo "Factura (PDF o foto)" en
    Cargar gasto / Editar, y "Subir factura" en los gastos que no tienen
    (`openModalSubirFactura`). Se sube después de guardar el gasto
    (`subirFacturaGasto`); si falla, el gasto queda cargado y avisa. Va a
    Drive, a la carpeta de la obra (código) o a "Facturas de gastos" si no es
    de obra, y queda el link en `p.facturaUrl` ("📎 Factura" en A pagar, en
    el historial y en los gastos de la obra). En A pagar, los gastos sin
    factura dicen "Sin factura · subir", para acostumbrarse a pedirla.
  - **Carpeta por obra en Drive:** `uploadFile` recibe `carpeta` y el backend
    usa (o crea) una subcarpeta con ese nombre dentro de la de documentos
    (`carpetaDe_`). Los documentos que se suben desde la obra van a su
    carpeta.
  - **Presupuesto para el cliente y remito en Drive:** botón "☁ Guardar en
    Drive" en la pantalla del presupuesto y en el remito. La app arma el HTML
    (`presupuestoClienteDoc`, `remitoDoc`, ahora con tablas en vez de flex
    para que Google lo convierta bien) y el backend lo convierte a PDF
    (acción `savePdf`) en la carpeta de la obra; se suma a Documentos de la
    obra (tipo "Presupuesto" o "Remito"). Si el presupuesto es de una obra
    todavía no guardada, avisa que primero se guarde. El PDF de Drive lo
    arma Google: puede verse algo más simple que el que se descarga desde el
    navegador (la marca de agua BORRADOR, además, sale como leyenda arriba).
  - **eCheq a 30 días:** en "Pagar", "Sale de" suma "eCheq Galicia" y "eCheq
    BBVA" con fecha de entrega y **fecha de débito** (por defecto, 30 días
    después). Se guarda como pago programado a la fecha de débito con
    `echeq:true` y `emitido` (fecha de entrega): no saca plata hasta ese día
    (lo aplica `reconciliarPagosProgramados`, como cualquier programado), pero
    la factura queda cubierta — `pagoSaldoAPagar` = saldo − eCheq sin
    debitar — así que sale de A pagar y el estado dice "eCheq — se debita
    dd/mm". Se puede pagar una factura con varios eCheq o eCheq + otra cuenta
    (cargar fecha o medio después no los borra: `aplicarCompromisoDePago` y
    `submitFinalizarPago` los conservan). "Cancelar programado" / revertir
    los anula.
  - **Pagos del viernes:** "eCheq entregados hoy" (no salen del banco ese
    día, no suman a los pagos del día) y "eCheq a cubrir" (los que el banco
    debita en los próximos 30 días) con el saldo de cada banco al final del
    día, lo a cubrir y lo que queda (en rojo si no alcanza). El día del
    débito el eCheq figura en los pagos del día como "Débito de eCheq (hoy)"
    y sale de ese banco. También en el PDF.
  - **Requiere redeploy** (checklist arriba) para subir archivos a la carpeta
    de la obra, guardar el link de la factura y guardar PDFs en Drive. Hasta
    entonces: el backend actual ignora la carpeta (sube a la carpeta general)
    y no conoce `savePdf` (avisa que no se pudo), y el link de la factura se
    pierde al recargar. Los eCheq no necesitan redeploy (viajan en
    `pagosRealizadosJSON`).
  - Probado (`tests/sincronizacion/etapa3-tests.js`, 32 pruebas, con un Drive
    simulado en `gas-server.js` — `/drive` lista carpetas y archivos):
    factura al cargar y después, carpeta de la obra y "Facturas de gastos",
    link guardado y conservado ante una pestaña con la versión vieja; eCheq
    sin mover caja, factura cubierta, fuera de A pagar, eCheq + transferencia,
    hoja del viernes (entregados, a cubrir, saldo por banco, débito ese día,
    PDF), débito al llegar la fecha, guardado, otra pestaña y revertir;
    presupuesto y remito en la carpeta de la obra (sin duplicar carpeta) y en
    Documentos; obra sin guardar; 390px. Las demás suites siguen pasando.
- **Cambio (30/12): los costos fijos se cargan desde "Cargar gasto" y caen
  en la grilla.** El equipo cargaba los costos fijos como gasto (y los veía
  en Pagos del viernes), pero en la grilla de Costos fijos solo entraban si
  el detalle coincidía exacto con un concepto; si no, cada variante quedaba
  en una fila suelta. Ahora, en Cargar gasto con tipo "Gasto fijo":
  - En vez del detalle libre hay un campo **"Costo fijo"** con buscador: se
    elige un concepto de la grilla (o el nombre de una fila suelta) o se
    escribe uno nuevo, que se crea al guardar (`state.costosFijos`, con ese
    monto, medio y día). Al elegir uno existente se completan monto, IVA,
    cantidad, proveedor y "Sale de" del **último mes cargado**
    (`onCfConceptoInput`, `cfUltimoPago`), editables; una nota dice el último
    monto o que es nuevo (`cfActualizarNota`).
  - **"Mes al que corresponde"** (`f-periodo`): por defecto el mes de la
    fecha de pago (`cfPeriodoDesdeFecha`), editable (ej. el alquiler de
    diciembre pagado el 5 de enero). El gasto queda con `costoFijoId` +
    `periodo` (mismo `vinculoJSON` que ya guarda el backend — sin redeploy).
  - Si ese concepto ya tiene un gasto en ese mes, pide confirmación.
  - La referencia mensual del concepto (gris de los meses que vienen) pasa a
    ser el último monto cargado (también al registrar desde una celda).
  - Lo ya cargado no se toca: las filas sueltas siguen igual; elegir su
    nombre crea el concepto y los gastos anteriores con ese nombre pasan a su
    fila. Editar un gasto fijo viejo muestra su concepto y mes y, al
    guardar, lo ata (sin mover plata). Pasar un fijo a otro tipo lo desata.
  - Los fijos automáticos (quincenas de jornales, cargas sociales,
    adelantos — `cfEsFijoAutomatico`) se siguen editando con el detalle de
    siempre.
  - Probado (`tests/sincronizacion/costosfijos-tests.js`, 30 pruebas): alta
    de un concepto nuevo (pagado, caja, grilla), mes siguiente eligiendo el
    existente (sugerencia, datos del mes anterior, programado, referencia,
    dos meses en la grilla), aviso de carga doble, mes elegido a mano, fila
    suelta vieja, editar un gasto viejo, quincena y gasto variable sin
    cambios, guardado, otra pestaña y 390px. Las demás suites siguen
    pasando.
- **Cambio (30/12): A pagar ya no marca "Sin factura · subir".** A pedido
  del dueño (la marca daba a entender que subir la factura completaba los
  datos solo, y eso todavía no existe). La factura se sigue adjuntando desde
  Cargar gasto / Editar y con "Subir factura" en el Historial y los gastos
  de la obra. Pendiente: leer el PDF de la factura (texto + QR de AFIP) para
  completar proveedor, número, fecha, neto, IVA y percepciones — se espera
  que el dueño pase facturas de ejemplo. Probado en `etapa3-tests.js`.
- **Nuevo (30/12): leer la factura en PDF al cargar un gasto.** En Cargar
  gasto / Editar, "📄 Cargar desde factura (PDF)" (o elegir el PDF en el
  campo de la factura) lee el texto del PDF en el navegador (pdf.js de
  cdnjs, se carga solo cuando hace falta — `cargarPdfJs`) y completa:
  proveedor (por CUIT; si no existe, lo propone con nombre y CUIT — campo
  nuevo "CUIT del nuevo proveedor"; si se encuentra por nombre y no tenía
  CUIT, se le guarda), número, fecha de factura, importe sin IVA (= neto
  gravado, cantidad 1), IVA 21%, percepciones de IVA / IIBB / Ganancias,
  detalle (de la descripción, si está vacío) y Nº de OC (si la factura dice
  "OC 0082" → OC-0082). El PDF queda adjunto como siempre.
  - **Nunca carga la fecha de pago ni el "Sale de"**: la factura no quiere
    decir que esté pagada (a pedido del dueño). El vencimiento se muestra
    como dato.
  - **Cuadro "Leído de la factura"** (`factCuadroHtml`, `factControl`):
    verde si neto + IVA + percepciones = total y el gasto queda igual al
    total; rojo si no cierra, si es nota de crédito o si tiene IVA distinto
    de 21% (la app solo calcula 21%); ámbar para factura B/C (se carga el
    total, sin IVA), exento, percepciones sin clasificar, CUIT receptor que
    no es el de la empresa. Al guardar pide confirmación si el gasto no da
    el total de la factura, si es nota de crédito o si esa factura de ese
    proveedor ya está cargada (`factDuplicados`, mismo criterio de número
    que la importación de pagos).
  - **OC ya comprada:** si la factura es de una OC comprada, ofrece
    "Adjuntar la factura a ese gasto" (`factAdjuntarAOc`): completa número,
    fecha y proveedor del gasto de la OC y adjunta el PDF, sin crear otro
    gasto ni tocar montos (avisa si el total no coincide). Si la OC no está
    comprada, avisa que conviene marcarla comprada desde Órdenes de compra.
  - **"Subir factura" en un gasto ya cargado:** si es PDF, lo lee, dice qué
    va a completar (número, fecha, proveedor — solo lo que falta) y si el
    total coincide con el gasto; nunca cambia montos.
  - Interpreta el formato de las facturas que pasó el dueño y el
    "Comprobante en línea" de AFIP (`factLineas`, `factParsear`). Fotos y
    PDF escaneados (sin texto) no se leen: se adjuntan y se carga a mano.
  - Sin backend ni cambios al guardado. No se guardaron facturas reales en
    el repo (es público): las pruebas generan las suyas.
  - Probado (`tests/sincronizacion/facturas-tests.js`, 40 pruebas, y con
    las dos facturas reales del dueño vía `FACTURAS_REALES`): factura A con
    percepción de IIBB y proveedor nuevo, proveedor por CUIT, factura
    repetida, OC comprada y sin comprar, factura B, IVA 10,5%, nota de
    crédito, importes que no cierran, formato AFIP, escaneo y foto, "Subir
    factura" (completa / no coincide), guardado, otra pestaña y 390px. Las
    demás suites siguen pasando.
- **Cambio (30/12): eCheq al cargar el gasto, orden de A pagar y calendario
  en Pagos del viernes.** Pedido del dueño:
  - **eCheq en "Sale de"** de Cargar gasto, Pagar al proveedor y la hoja del
    viernes (antes solo estaba en "Pagar", así que no se usaba y nunca
    aparecía el débito en la hoja): "eCheq Galicia" y "eCheq BBVA
    (Francés)" (`echeqTxt`). Piden fecha de entrega, fecha de débito (30
    días por defecto) y monto (por defecto todo el gasto / el saldo). Todo
    pasa por `registrarEcheq` (lo usa también "Pagar"): la factura queda
    cubierta y la plata sale del banco el día del débito
    (`reconciliarPagosProgramados`), que es cuando figura en Pagos del
    viernes; el día de la entrega figura en "eCheq entregados". En Cargar
    gasto un eCheq oculta "Sin fecha de pago" (la fecha pasa a ser la de
    entrega); editar un gasto que ya tiene su eCheq no lo duplica. En
    Pagar al proveedor cubre las facturas más viejas primero. En la hoja,
    elegir un eCheq en "Sale de" abre un formulario con la fecha de la hoja
    como entrega (`openModalEcheqViernes`). Sin backend (viaja en
    `pagosRealizadosJSON`).
  - **A pagar en una sola tabla** (antes, grupos Vencidos / Este viernes /
    Próximos / Sin fecha): por defecto lo último cargado arriba; flechitas
    ▲▼ en el título de cada columna (`apagarOrdenar`); los grupos pasan a
    ser una etiqueta "Vencido" / "Este viernes" en la fecha de pago. La
    fecha de carga sale del id del gasto (`fechaCargaPago`; si no se puede
    leer, la posición en la lista) y la columna **"Cargado" está oculta por
    defecto** (tilde "Mostrar fecha de carga"). Orden y tilde se recuerdan
    en cada dispositivo (`localStorage`, `aq-apagar-orden`).
  - **Pagos del viernes:** se sacó la sección "Órdenes de compra sin
    comprar (opcional)". La fecha se elige con un calendario propio
    (`pvRenderCal`) que pinta los días con pagos: verde = pagos hechos,
    ámbar = pendientes / programados / débitos de eCheq
    (`pvDiasConPagos`), con mes anterior / siguiente y accesos "Este
    viernes" / "Hoy" — para encontrar pagos hechos un jueves o miércoles por
    feriado.
  - Sin backend ni cambios al guardado.
  - Probado (`tests/sincronizacion/echeq-apagar-tests.js`, 39 pruebas):
    eCheq desde Cargar gasto (total y parcial, edición sin duplicar), desde
    la hoja y desde Pagar al proveedor, sin mover caja hasta el débito,
    entrega y débito en la hoja, calendario (colores, navegación, elegir
    día), orden de A pagar (por defecto, por saldo ▲▼, cualquier columna,
    recordado al recargar), columna Cargado oculta/visible, guardado, otra
    pestaña y 390px. `tesorero` y `viernes` ajustadas; las demás suites
    siguen pasando.
- **Fix (30/12): Pagos del viernes muestra la factura adjunta.** Un gasto
  con la factura subida pero sin número cargado (ej. "Sueldo diciembre
  Leandro") mostraba "📎 Factura" en A pagar pero "—" en la hoja del viernes,
  que solo miraba número de factura / OC. Ahora la columna Factura / OC de la
  hoja muestra también el link "📎 Factura" (en el PDF, "Factura adjunta").
  Solo de pantalla. Probado en `echeq-apagar-tests.js` (E6b).
- **Cambio (30/12): completar el número de factura en gastos que ya tienen
  la factura adjunta.** El "Sueldo diciembre Leandro" tenía la factura
  subida (17:49) antes de que existiera el lector de PDF (18:02), así que
  quedó sin número. El lector sí lee esa factura (C 0001-00000011, formato
  AFIP — probado con el PDF real, sin guardarlo en el repo).
  - Los gastos con factura adjunta y sin número muestran "Completar Nº"
    junto a "📎 Factura" (Historial, A pagar, gastos de la obra): se elige el
    mismo PDF, se lee y se completa número, fecha y proveedor si faltan
    (`openModalSubirFactura(id, true)` / `submitSubirFactura(id, true)`),
    **sin volver a subir el archivo** ni tocar montos.
  - Respaldo por nombre de archivo (`factDesdeNombre`): las facturas que baja
    AFIP se llaman `CUIT_tipo_PV_número.pdf`; si el texto no trae el número
    (o es un escaneo sin texto), se toma de ahí.
  - Sin backend. Probado en `facturas-tests.js` (L9b) y con el PDF real.
- **Cambio (30/12): vuelve una cuenta libre en Pagos del viernes.** A pedido
  del dueño, en "Saldos al iniciar el día" hay otra vez una tarjeta "Cuenta
  libre" (una sola, antes eran dos) con nombre y saldo a elección. Se guarda
  por fecha junto con los otros saldos (`pvState.saldos.libre` y
  `libreNombre`, dentro de `datosEmpresa.saldosViernes` — sin redeploy), la
  ve todo el equipo y sale en la hoja y el PDF con su nombre (sin nombre,
  una línea para completar). No es una cuenta de la que salgan pagos.
  Probado en `viernes-tests.js`; las demás suites siguen pasando.
