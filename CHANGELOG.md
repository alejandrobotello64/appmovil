# Versiones

## 1.1.47

- Inventario: se vacían las existencias de productos (quedan en catálogo), se borran todos los lotes y se quitan fabricación y caducidad. Los equipos no se tocan.

## 1.1.46

- Clientes: al editar el contacto principal del directorio se actualizan el contacto del cliente y el de sus órdenes de servicio.

## 1.1.45

- Cotizaciones: el filtro Cancelada / Rechazada / Vencida / Todas ya muestra esas columnas en el tablero (antes parecían desaparecer al salir de Abiertas).

## 1.1.44

- Órdenes de servicio: al editar un cliente se actualizan nombre y contacto en sus OS; en Recepción se puede cambiar el cliente (y equipo) de una orden existente.

## 1.1.43

- Kits de anestesia pediátricos: 72 kits, uno por combinación (bolsa de 0.5 o 1 L × mascarilla 2, 3 o 4 × tubo con globo 4.0, 4.5, 5.0 o 5.5 × cánula de 60, 70 u 80 mm), con las tallas en el nombre; se dan de alta los tubos (INS-242 a INS-245) y las cánulas (INS-246 a INS-248). En la cotización, los kits van antes que los productos solo al buscar «kit» o su clave, y se avisa cuántos más coinciden para afinar con la talla.

## 1.1.42

- Kits de anestesia de adulto: se agregan el filtro inspiratorio (CareStar 35 Plus, ACC-2100) y el exhalatorio (SafeStar 55 Plus, ACC-1901) a los cinco kits; las partidas ya cotizadas sin cambios propios toman el kit registrado y también los llevan.

## 1.1.41

- Kits de anestesia: un kit por combinación con la talla en el nombre, en lugar de alternativas: adulto básico con cánula de 90 o 100 mm, mínimamente invasivo con 90, 100 o 110 mm y 12 kits neonatales (mascarilla 0 o 1 × tubo con globo 2.5, 3.0 o 3.5 × cánula de 40 o 50 mm); se dan de alta las cánulas de 40 y 50 mm (INS-240 e INS-241).

## 1.1.40

- Kits: nuevo «KIT DE ANESTESIA NEONATAL» (KIT-000009) con circuito neonatal, bolsa de 0.25 L, mascarilla facial n.º 0 o 1, tubo endotraqueal de 2.5, 3.0 o 3.5 mm y sensor EEG Masimo SedLine; se dan de alta en el catálogo la bolsa de 0.25 L y los tres tubos (INS-236 a INS-239).

## 1.1.39

- Surtimientos: el listado de solicitudes y el panel de productos a surtir quedan a la par, con el mismo ancho y alto; los productos se acomodan en dos columnas cuando el panel es ancho.

## 1.1.38

- Cotizaciones: la lista de resultados al buscar un producto o agregar un componente al kit ya no queda recortada detrás del recuadro de partidas y muestra los nombres completos; el resumen del kit (al editar y en el detalle) lista cada componente con marca, modelo, n.º de parte y código de catálogo.

## 1.1.37

- Cotizaciones: el PDF desglosa cada kit con sus componentes (cantidad por kit, marca, n.º de parte y código de catálogo), marca las alternativas como «una opción por kit» y usa los componentes ajustados en la cotización; la descripción ya no se encima con la cantidad.

## 1.1.36

- Kits: se registran HGMEL-MCUR1439 (anestesia general mínimamente invasivo adulto) y HGMEL-MCUR1438 (cirugía general pediátrico básico) con los productos del catálogo, y la clave del primer kit se corrige a HGMEL-MCUR1437 como viene en el listado.

## 1.1.35

- Kits: el kit HGMEL-MCURI437 ya incluye el sensor de profundidad anestésica (RD SedLine adulto por pieza, INS-234), enlazado a su caja de 25 (INS-20) para la apertura de caja.

## 1.1.34

- Cotizaciones: los componentes de un kit se pueden modificar solo para esa cotización (cantidades, alternativas, quitar o agregar productos) sin cambiar el kit registrado; el surtimiento usa esos componentes.

## 1.1.33

- Kits de venta: un kit se cotiza como un solo producto con su clave (p. ej. HGMEL-MCURI437) y, al solicitar el surtimiento, se pide a almacén por sus componentes para descontarlos del inventario; admite alternativas, como la medida de la cánula.

## 1.1.32

- Entradas: con «Recepción de orden de compra» se muestran las órdenes por recibir; al elegir una, los escaneos se asignan a sus partidas y la orden se actualiza al registrar.

## 1.1.31

- Entradas: la serie de equipos (y productos con control por serie) se puede editar en las partidas ya agregadas; avisa si queda vacía o repetida.

## 1.1.30

- Inventario: existencias de accesorios en 0 (queda solo el catálogo); respaldo previo guardado en la base de datos.

## 1.1.29

- Inventario: existencias de insumos, refacciones y medicamentos en 0 (queda solo el catálogo); respaldo previo guardado en la base de datos.

## 1.1.28

- Inventario: el equipo ACC-1758 (Co-Oximeter Rainbow Pronto Neonatal) cambia su SKU a EQ-63; historial y series conservados.

## 1.1.27

- Inventario: EQ-24 (Paletas water resistant Philips) deja de ser equipo y pasa a refacciones, conservando existencias, serie y lote.

## 1.1.26

- Inventario: ACC-2364 (Kit Pronto Masimo) deja de ser equipo y pasa a accesorios, conservando existencias y series.

## 1.1.25

- Inventario: 11 registros que estaban como equipos pasan a su categoría real (accesorios, refacciones o insumos), conservando existencias, series y lotes.

## 1.1.24

- Entradas: lote, fecha de fabricación y caducidad se pueden editar en las partidas ya agregadas a la lista.

## 1.1.23

- Inventario: SKUs cortos sin ceros de relleno (p. ej. ACCESORIOS-000012 → ACC-12, EQUIPO-000026 → EQ-26).

## 1.1.22

- Inventario: paginación 10/20/50/100 productos por página; el catálogo se muestra sin esperar todo el stock.

## 1.1.21

- Escáner: la cámara ya no se abre sola; solo al pulsar «Usar cámara».

## 1.1.20

- Inventario: desde la ficha se puede eliminar un lote o una serie (con ajuste de faltante si aún hay existencia).

## 1.1.19

- Órdenes de servicio: los checklists ya no se cortan en 9/14 (paginación >1000 filas al cargar puntos de revisión).

## 1.1.18

- Órdenes de servicio: menú PDF completo (sin recorte); checklists de diagnóstico/pruebas sugieren y aplican la plantilla correcta del equipo.

## 1.1.17

- Inventario: carga completa de lotes/caducidades (paginación >1000 filas) para que productos como Ventstar no queden sin detalle.

## 1.1.16

- Entradas: sugiere ubicación (stock, ficha o categoría) y permite cambiarla; ya no obliga a elegirla en cada alta.

## 1.1.15

- Salidas: recomienda lote o serie con ubicación; se puede cambiar; la ubicación ya no es obligatoria.

## 1.1.14

- Clientes: navegación por URL entre ficha, equipos e historial, con migas de pan y filtros por estado/equipo.

## 1.1.13

- Vale PDF de entradas: muestra series y fechas de fabricación/caducidad. Lámparas Polaris consolidadas como equipo (EQUIPO-000026).

## 1.1.12

- Las salidas descuentan del bin real con existencia (lote/ubicación física), sin exigir la ubicación de categoría.

## 1.1.11

- En salidas, al escanear se selecciona el producto y puedes elegir otro lote existente antes de agregar.

## 1.1.10

- Corrige lectura GS1 de etiquetas tipo MP00303: el lote ya no se traga la ref (240) ni cambia el producto.

## 1.1.9

- Cámara en entradas: mejor extracción de lote, fabricación y caducidad (GS1, AI 15/11 y texto legible).

## 1.1.8

- En órdenes de servicio: partidas ordenables por columna, n.º de referencia visible y layout móvil sin desborde.

## 1.1.7

- En celular, las fichas de inventario caben en el ancho de la pantalla (campos y botones sin desborde).

## 1.1.6

- Varios productos en una sola entrada o salida comparten el mismo folio y un solo vale PDF.

## 1.1.5

- Entradas y salidas generan vale PDF imprimible al registrar, con reimpresión desde el historial.

## 1.1.4

- La lista de escaneados en entradas/salidas se ordena al hacer clic en las columnas.

## 1.1.3

- En entradas/salidas se pueden filtrar y ordenar productos por categoría, marca, nombre o SKU.

## 1.1.2

- Se cargaron al almacén de Villahermosa las series del inventario Masimo del 18 de febrero de 2026.

## 1.1.1

- Al escanear una entrada se pone la ubicación registrada del producto, o se escribe una nueva en la línea.

## 1.1.0

- La versión se muestra junto al nombre en el menú.
