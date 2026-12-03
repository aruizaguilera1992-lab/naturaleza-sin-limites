# Blog en formato presentación interactiva

Todos los artículos (locales y los del panel editorial) se leerán como una presentación de diapositivas, al estilo del ejemplo de Canva, adaptada a la estética oscura con naranja de la web.

## Cómo se verá
- **Portada (diapositiva 1)**: foto del artículo a pantalla completa con capa oscura, categoría, título grande, autor con foto, fecha y tiempo de lectura.
- **Una diapositiva por apartado**: cada título del artículo abre una nueva diapositiva con su texto. Si el apartado tiene imagen, se muestra en grande junto al texto (en móvil, encima). Los apartados largos permiten desplazarse dentro de la diapositiva.
- **Diapositiva final**: autor, vídeo relacionado (si lo hay), artículos relacionados y llamada a reservar/WhatsApp.
- **Navegación**: flechas en pantalla, teclado (← →), deslizar con el dedo en móvil, puntos/miniaturas para saltar a cualquier diapositiva, contador «3 / 9» y barra de progreso naranja.
- **Transiciones** suaves entre diapositivas (deslizamiento y aparición del texto).
- **Botón «Pantalla completa»** y botón «Ver como texto» para quien prefiera leer el artículo seguido.
- El enlace guarda la diapositiva actual (p. ej. `#3`) para compartirla.

## Qué no cambia
- Textos, fotos, fechas y tiempos de lectura de los artículos.
- SEO: el texto completo sigue en la página para buscadores; título, descripción y datos estructurados intactos.
- La lista del blog y el panel de edición (la vista previa del panel usará también diapositivas).

## Detalles técnicos
- Nuevo `src/lib/blogSlides.ts`: divide el contenido markdown por encabezados `##` en diapositivas (intro antes del primer `##` = diapositiva 2), extrae la primera imagen de cada apartado; reutiliza el renderizador escapado existente (`safeInlineMarkdown`, `parseSafeImageMarkdown`). Test unitario de la división.
- Nuevo `src/components/blog/BlogPresentation.tsx` con Framer Motion (`AnimatePresence`), atajos de teclado, gestos táctiles, Fullscreen API y `hash` en la URL; respeta `prefers-reduced-motion`.
- `BlogPost.tsx`: sustituye `BlogArticleContent` por la presentación; la vista «texto» renderiza `BlogArticleContent` actual. Todas las diapositivas en el DOM (ocultas visualmente las inactivas) para indexación.
- Tokens de diseño existentes; sin cambios de base de datos.
