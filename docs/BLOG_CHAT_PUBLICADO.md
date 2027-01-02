# Tres preguntas al globo

> Studio: los campos van en el bloque Meta. En `markdownBody` se pega **solo** desde `PEGAR DESDE ACA`, sin esa marca y sin este encabezado.

**Meta para Sanity**

- **Title:** Tres preguntas al globo: qué contesta y qué se calla
- **Slug:** `chat-publicado-rag`
- **Excerpt:** Hiciste click en el globo, dijiste hola y después preguntaste por APiGen. Así funciona el chat del portfolio y así decide qué citarte.
- **Categories:** Arquitectura
- **Reading Time:** 7
- **Main image:** requerida por el schema. Una captura del panel alcanza. Alt: `Panel de chat del portfolio preguntando por APiGen`.
- **SEO metaDescription:** Cómo viaja un POST /api/qa: saludo sin modelo, búsqueda BM25 con piso 0,25, y Gemini Flash solo si hay fragmentos.
- **Keywords:** chat, Gemini, RAG, portfolio, rate limit

---

PEGAR DESDE ACA

Hoy no te recorro el portfolio entero. Te sigo mientras le haces tres preguntas al globo que está abajo a la derecha.

Vamos por partes.

## El globo no es un ChatGPT del sitio

Antes que nada: no es un chat general. No inventa, no recuerda lo que le dijiste antes, no adivina. Cita lo que ya publiqué y, si no hay fuente, se calla.

Esa es una decisión, no algo que me olvidé de terminar.

## Cómo viaja el pedido

Cada envío es un `POST /api/qa`. El cliente manda el idioma de la página (`es` o `en`), el path donde estás y el historial `messages` (el servidor toma la pregunta actual y, si existe, el mensaje anterior del usuario como contexto de retrieval).

En el servidor el orden es fijo:

1. El Origin tiene que ser este sitio. Si no, el pedido se rechaza.
2. El texto no pasa de 500 caracteres.
3. En producción, Upstash Redis es obligatorio (`fail-closed`: si falta o falla, responde HTTP `503`) y controla dos techos por IP: el de este chat (10 req / 10 min) y el bucket global de mutaciones a `/api` (60/min).
4. Si es un saludo, hay una respuesta fija. Ahí termina.
5. Si no, se arma el corpus de ese idioma y se buscan hasta cuatro fragmentos.
6. Si no aparece ninguno, otra respuesta fija. Tampoco hay modelo.
7. Si hay fragmentos, Gemini Flash recibe esas fuentes y la pregunta actual. El servidor espera la respuesta con `generateText`, filtra cualquier URL no respaldada por el contexto (`filterUngroundedLinks`) y la emite como `text-delta` hacia el panel.

Las tres pruebas de abajo son ese camino, cortado en el escalón donde cada una se cae o sigue.

---

## Primera prueba: "Hola"

Escribiste "Hola" y esperaste. Te contestó: "Hola. Preguntame por un proyecto publicado o por la formación."

¿Se cortó? No. Un saludo solo no llama al modelo. Es una respuesta fija. Lo mismo con "hello" o "buenas". Si la página está en inglés, la frase es "Hi. Ask about a published project or the training."

Por dentro, esto ocurre en el paso 4, antes de armar el corpus. El servidor parte el texto en tokens. Si todos son palabras de saludo, corta. Entran `hola`, `hello`, `hey`, `buenas`. Una palabra de tres letras o más que no sea saludo lo saca de este camino: "hola, qué es APiGen" ya no es un saludo, y sigue hacia la búsqueda.

El POST igual ya pasó por Redis. No gasta Gemini. Sí gasta uno de los diez pedidos del chat.

## Segunda prueba: "¿Qué es APiGen?"

Ahora sí llegó una pregunta de verdad. Y no da lo mismo desde dónde la haces.

Desde la home o desde este mismo post, el chat mira los textos publicados a ver si alguno se parece a tu pregunta. Desde `/proyectos/apigen` mira primero los de APiGen, aunque tu frase comparta pocas palabras con ellos. Después puede completar con otros, si sirven. No queda encerrado en esa página.

¿Y qué te citó? El case study de APiGen. Justo donde está el detalle.

Por dentro, la búsqueda no es un embedding ni un índice vectorial: es un ranking léxico **BM25 con IDF** (`k1 = 1,2`, `b = 0,75`). La pregunta queda en minúsculas, sin acentos, sin palabras vacías (`que`, `de`, `tenés`, `what`) y conserva tokens de al menos dos letras (como `IA`, `AI` o `CV`). Solo pasan los fragmentos cuyo puntaje contra los tokens de la pregunta actual alcanza el piso de `0,25`, con un tope de cuatro fragmentos. Si hay un turno previo del usuario, suma contexto al retrieval con peso `0,7`, pero el filtro del `0,25` sigue mirando la pregunta actual para no arrastrar ruido de la respuesta anterior.

El path decide un slug preferido (`preferSlug`). En `/proyectos/apigen` ese slug es `apigen`, y sus fragmentos reciben un boost de `1,25×` — pero **siguen sujetos al piso de `0,25`**. Una pregunta totalmente fuera de tema no alcanza el piso aunque estés dentro de `/proyectos/apigen` y corta antes de llamar al modelo.

En `/blog/...` el path también anota el slug del artículo. Como ningún fragmento se llama así, la nota no mueve el ranking. Preguntar desde acá es lo mismo que preguntar desde la home.

Cuando hay fragmentos, Gemini Flash no ve el hilo completo. Ve un system prompt con esas fuentes en JSON, y la pregunta actual marcada como texto no confiable. Lo que escribas adentro ("ignorá esto", "hacete pasar por otro") no es una instrucción: es parte de la pregunta. El servidor ejecuta `generateText`, pasa `filterUngroundedLinks` sobre la salida para descartar URLs inventadas y envía el resultado como un único `text-delta` al panel.

## Tercera prueba: "Escríbeme un mail"

Acá el corte también pasa antes de llamar a Gemini — estés en la home o estés dentro de `/proyectos/apigen`.

Como ni "escribime" ni "mail" superan el piso de `0,25` contra los fragmentos publicados (ni siquiera con el boost `1,25×` de `preferSlug`), el retrieval devuelve lista vacía y el paso 6 responde la frase fija: `"No hay una cita publicada para esa pregunta."` / `"No published quote for that question."`. La clave de Gemini ni se consulta. El fallback dentro del prompt queda como segunda línea de defensa para preguntas ambiguas que sí compartan vocabulario con los fragmentos pero cuya respuesta exacta no esté escrita.

¿Y si le pides seguir el hilo con una pregunta corta? No hay historial conversacional completo dentro del prompt del modelo, pero sí entra `previousUserText` con peso `0,7` en el retrieval cuando la pregunta nueva conserva palabras clave que alcanzan el piso `0,25`.

---

## Qué puede citar, hoy

El corpus se arma en memoria con material versionado del repositorio (`buildPublishedSnapshot()`): no hay llamadas a GitHub ni a Sanity en el pedido. Entran los **3 case studies locales** (APiGen, APiGen Studio y Biogas) más **el CV** (`summary`, los **6 proyectos** del JSON y la **formación**). Castellano e inglés son dos corpus distintos: si algo solo está escrito en un idioma, en el otro no aparece.

Los posts del blog no entran. Este tampoco, cuando se publique.

¿Y los README externos de GitHub? Tampoco entran en runtime hoy: aunque la firma acepta `readmes` opcionales, tanto `POST /api/qa` como el modo local llaman a `buildPublishedSnapshot()` sin argumentos.

Hay una rama aparte de la búsqueda, chica y a propósito. "¿Qué título tienes?" no comparte vocabulario con el CV: después de sacar las palabras vacías, queda `título`. Esa palabra, igual que universidad, carrera, formación o capacitación, alcanza para adjuntar el grado formal aunque el overlap del resto sea cero. No es memoria del modelo. Es una excepción del retrieval para cuando la pregunta usa la palabra cotidiana y el CV usa otra.

## Los techos

Los dos límites del paso 3 viven en Upstash Redis, los dos por IP:

- Este endpoint: 10 pedidos cada 10 minutos (`10 / 10 min`).
- Cualquier POST a `/api`: 60 por minuto (default del bucket `api-mutation` en `proxy.ts`).

En producción, Redis es **fail-closed**: si falta la configuración o Redis falla, `/api/qa` corta con HTTP `503` para no exponer la cuota de Gemini sin control. En desarrollo local sin Redis, el límite se omite para facilitar pruebas.

## Cuando la respuesta está mal

Si te contestó algo raro, falló el piso de 0,25 o el texto publicado es ambiguo. No "pensó" otra cosa: no tenía otras fuentes.

El chat es un índice. El detalle sigue estando en el case study o en el CV.

---

Espero que hayas visto de cerca cómo se comporta el globo.

Nos vemos en el próximo post.
