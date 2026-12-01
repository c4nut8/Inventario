# Inventario Patrimonial (PWA)

Aplicación web para **verificar y mantener actualizado el inventario patrimonial** de una municipalidad. Funciona en el celular, **sin internet**, y se publica gratis en GitHub Pages. No necesita servidor ni base de datos: los datos se guardan en el propio dispositivo (IndexedDB).

> Los datos que trae son **de demostración (ficticios)**. Reemplázalos importando tu Excel desde *Datos → Importar*.

## Qué resuelve

Cada bien acumula etiquetas de varios años (2016, 2018, 2019, 2021/22, 2023, 2024, 2025…), con códigos distintos, y muchos bienes no tienen código patrimonial. La app mantiene:

- **Un ID interno permanente** por bien y su **historial de etiquetas**: al escanear *cualquier* código (de cualquier año), el sistema encuentra el bien.
- **Verificación en campo**: elegir ambiente → escanear → Encontrado / No encontrado, ambiente, estado, situación, serie, nota y foto.
- **Conciliación** contra el inventario: Coincide, Faltante, Sobrante, Cambió de lugar, Cambió de estado, Pendiente.
- **Regularización**: aplica a la base los cambios confirmados en campo.
- **Fichas por ambiente** en el formato de levantamiento (imprimir o guardar PDF) y **hoja de etiquetas QR**.
- **Importar / exportar Excel**, respaldo en JSON y **campañas** de verificación (cada año se inicia una nueva sin perder el historial).

## Publicar en GitHub Pages

1. Crea un repositorio en GitHub (por ejemplo `inventario-patrimonial`).
2. Sube **todo el contenido de esta carpeta** a la raíz del repositorio (`index.html` debe quedar en la raíz).
3. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. Espera 1–2 minutos. La app quedará en `https://TU-USUARIO.github.io/inventario-patrimonial/`.
5. Abre ese enlace en el celular (Chrome/Android o Safari/iPhone) y usa **“Instalar aplicación” / “Añadir a pantalla de inicio”**.

La cámara solo funciona con **HTTPS**; GitHub Pages ya lo incluye.

### Actualizar la app después
Edita los archivos, y en `sw.js` cambia `VERSION` (por ejemplo `inv-v1.0.1`) para que los celulares descarguen la versión nueva.

## Probar en tu computadora

```bash
python -m http.server 8000
# abrir http://localhost:8000
```
(La cámara también funciona en `localhost`.)

## Importar tu inventario desde Excel

*Datos → Descargar plantilla de Excel*. Columnas reconocidas:
`Cód. Patrimonial`, `Cód 2025`, `Cód 2024` (o cualquier `Cód AAAA`), `Denominación`, `Marca`, `Modelo`, `Color`, `Serie`, `Dimensiones`, `Estado` (N/B/R/M/X/Y), `Situación` (U/D), `Observación`, `Ambiente`, `Unidad orgánica`, `Local`, `Piso`, `Responsable`.
Los ambientes que no existan se crean automáticamente. Escribe `S/C` si el bien no tiene código patrimonial.

## Estructura

```
index.html            Aplicación
css/styles.css        Estilos (incluye formato de impresión)
js/db.js              Almacenamiento local (IndexedDB)
js/demo.js            Generador del inventario de demostración
js/logic.js           Conciliación, importación y exportación
js/ui.js              Pantallas
sw.js, manifest       Funcionamiento sin conexión e instalación
vendor/               html5-qrcode (escáner), SheetJS (Excel), qrcode-generator
```

## Importante

- Los datos viven **solo en el dispositivo** donde se usan. Descarga un **respaldo** (*Datos → Respaldo*) con frecuencia, o exporta a Excel.
- Para trabajar entre varias personas/celulares sin juntar archivos a mano, el siguiente paso sería conectar una base de datos compartida (por ejemplo Supabase).
- No fotografíes etiquetas con contraseñas (como la clave Wi‑Fi de un router) ni subas datos personales (DNI) a un repositorio público.
