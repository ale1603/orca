# OpenSalud · panel «Tablero» (columnas con reglas que lanzan bots)

Fecha: 2026-12-10 · Rama: `opensalud` · Estado: borrador pendiente de revisión del usuario (diseño aprobado por secciones en el chat; mockups validados) · Fase 1 de 2.

## 1. Objetivo

Un tablero de tareas dentro de Orca, estilo el de Todoist, donde **mover una tarjeta a una columna encola los bots de esa columna**, de una en una y en el orden de la columna. Sustituye a las automatizaciones por hora/cron como forma de arrancar bots, y reúne en un sitio las tareas propias y las que se importan de GitLab.

Criterio de éxito: crear la columna «QA mío» con la regla «al entrar → bot plan de pruebas», importar una issue de GitLab, arrastrarla a esa columna y ver cómo el bot arranca con el título, el enlace y la descripción de la tarjeta, sin cron y sin abrir otra pantalla.

Se diseña para poder proponer **lo genérico** (tablero, reglas, cola, disparador) al Orca real; lo específico de GitLab queda en el fork.

## 2. Decisiones

| Tema | Decisión | Motivo |
| --- | --- | --- |
| Disparo | Fuente de eventos local `board` (`card_entered`), como Gmail/Calendar: se comprueba en esta máquina y no pasa por Orca Cloud. | Reutiliza `runForEvent`: historial, bot, prompt y límites de Orca; el texto del evento llega al bot. |
| Reglas | Cada regla de columna es una **automatización normal de Orca** con un disparador `board`. Se crea y edita desde el popover del tablero. | Aparecen en Automations y se pueden pausar allí. |
| Cola | Mover no lanza: encola `(tarjeta, regla)`. Un planificador suelta uno cada vez (ajustable), por orden de columna u orden manual. | Pedido del usuario: «en cola según el orden que voy poniendo». |
| GitLab | Fase 1: importar **a mano** (buscador con casillas) y pegar URL. Sin columnas con fuente automática. Mover **no escribe** en GitLab. | Decisión del usuario; sin riesgo sobre el equipo. |
| Capas | Genérico en `board/` (shared, main, renderer); GitLab en `opensalud/board/`. | Lo genérico se puede extraer como PR. |
| Datos | `userData/board/board.json` + `cards/<id>.md` + `attachments/<id>/`. Escritura atómica con copia `.bak`. | Las descripciones son datos valiosos. |
| Detalle | Cajón ancho sobre el tablero con editor markdown e imágenes; botón «Pantalla completa». | Decisión del usuario. |
| Todoist | No se toca: el flujo `Desarrollar` de Todoist sigue como está. El tablero no lo sustituye en esta fase. | Alcance. |

## 3. Alcance

| Fase 1 (esta spec) | No (fase 2 o más adelante) |
| --- | --- |
| Columnas, tarjetas, arrastre, alta rápida, cajón de detalle | Cerrar issue, cambiar etiquetas, comentar en MR/issue |
| Reglas «al entrar» con filtro opcional por etiqueta | Reglas «al salir» y reflejar la columna en etiquetas de GitLab |
| Cola con pausa, reordenar y límite de simultáneos | Columnas con fuente automática de GitLab |
| Importar de GitLab a mano y pegar URL | Sincronización continua con GitLab |
| Estados de tarjeta derivados del run de Orca | Varias tablas o tableros compartidos entre personas |

## 4. Arquitectura

```
src/shared/board/            tipos y reglas puras (tarjeta, columna, regla, cola) + tests
src/main/board/              almacén (board.json, cards, attachments), cola, emisor de eventos
src/preload/api/board/       puente IPC
src/renderer/src/components/board/   página «Tablero» (@dnd-kit), popover de reglas, chip de cola, cajón
src/*/opensalud/board/       importar de GitLab (reutiliza glab-api.ts: cola, caché y contador)
```

La sección «Tablero» se registra en `registry.ts` como las demás de OpenSalud.

### 4.1 Disparador `board`

- Tipo nuevo `AutomationBoardTrigger = { id, source: 'board', event: 'card_entered', column: string, label?: string }` en `src/shared/automation-event-triggers.ts`, al lado de los de Google.
- `isConnectorSource` lo excluye, de modo que nunca se envía a Orca Cloud.
- Evento: `key = <cardId>:<moveSeq>`, `subject = <cardId>`, `url` = enlace de GitLab si lo hay, `text` = título + descripción (tope 4096 caracteres; si se recorta, se añade la ruta del `.md` completo y las de los adjuntos). `takingAutomation` solo exige que `automation.on` contenga un disparador con el `id` del evento.
- Puntos de toque en Orca, cada uno con marcador `opensalud:core`: lista de fuentes y eventos, unión de disparadores, exclusión de la nube, nombres de fuente (`AUTOMATION_EVENT_SOURCE_NAMES`), validación al guardar y selector de fuentes del editor de automatizaciones. Los guía el compilador al ampliar la unión.

### 4.2 Cola

- `QueueItem = { id, cardId, ruleId, enqueuedAt, state: queued|running|done|failed, runId?, error? }`, guardada en `board.json`.
- El planificador libera hasta N elementos (por defecto 1) y llama a `runForEvent` con el evento de la tarjeta. Un elemento pasa a `done`/`failed` cuando el run de Orca llega a un estado final.
- Pausar detiene la liberación. Quitar un elemento en cola lo elimina. Reordenar cambia solo los que están en cola.
- No se duplica: una tarjeta con ese bot ya en cola o en marcha no vuelve a encolarse.

### 4.3 Arranque y reconciliación

Al abrir la app, cada `running` se compara con el run real: si ya es final, se cierra; si el run no existe, vuelve a `queued`. Así una caída no relanza dos veces ni pierde trabajo.

## 5. Modelo (`board.json`)

- `Column { id, name, order }`
- `Card { id, title, columnId, position, labels[], due?, workspaceId?, gitlab?: { project, kind: 'issue'|'mr', iid, url }, createdAt, updatedAt }` con la descripción en `cards/<id>.md`; imágenes pegadas copiadas a `attachments/<id>/` y enlazadas con ruta relativa.
- `Rule { id, columnId, automationId, when: 'enter', label? }`
- `QueueItem` como en 4.2.
- **Estado de tarjeta** (no se guarda): del último `QueueItem` y del run de Orca → sin bot · en cola · ejecutando · listo · error · te necesita.

## 6. Comportamiento

- Soltar una tarjeta en otra columna encola cada regla activa cuyo filtro cumpla. Reordenar dentro de la misma columna no dispara. Salir y volver a entrar dispara de nuevo (`moveSeq` nuevo).
- Alta rápida en la columna: Enter crea, Mayús+Enter abre notas, Esc cancela, atajo `N`. Pegar una URL de GitLab la resuelve (título y número) y la enlaza.
- Importar: diálogo con buscador, filtros (proyecto, etiqueta, asignado, abiertas), casillas, marca «ya en el tablero» y columna destino. Al importar se guardan título y enlace; el cajón tiene «Actualizar desde GitLab».
- Chip de cola en la barra superior: «N en marcha · M en cola»; su popover permite reordenar por arrastre, quitar, pausar y fijar cuántos a la vez.
- Mockups validados: [`2026-12-10-opensalud-tablero-mockups/`](2026-12-10-opensalud-tablero-mockups/README.md) (HTML y PNG; el resultado final es `08-tablero-fase-1`).

![Tablero, fase 1](2026-12-10-opensalud-tablero-mockups/08-tablero-fase-1.png)

## 7. Errores

- Sin VPN o `glab` roto al importar: el diálogo lo dice y no se guarda nada a medias.
- Run fallido: el elemento queda en `failed` con el motivo de Orca y botón de reintentar; la cola continúa con el siguiente.
- Automatización o bot de una regla borrados: el ⚡ de la columna se pone rojo y la regla no encola.
- `board.json` ilegible: se restaura la copia `.bak` y se avisa; no se sobrescribe en silencio.
- Imagen pegada que no se puede copiar: se avisa y la descripción conserva el texto.

## 8. Pruebas

- Unitarias (`shared/board`): disparo por columna y etiqueta, anti-duplicado, orden de cola y estado derivado.
- Main: planificador con reloj y runs falsos, reconciliación al arrancar y escritura atómica con `.bak`.
- Renderer: fixtures de columna, tarjeta y popover, como ya hace Orca.
- El e2e de verdad lo hace el usuario.

## 9. Fases de implementación

1. Núcleo sin interfaz: modelo, almacén, cola y disparador `board`, con tests.
2. Tablero: columnas, tarjetas, arrastre, alta rápida y chip de cola.
3. Popover de reglas, cajón de detalle y editor de descripción.
4. Importar de GitLab (capa `opensalud/board/`).

Cada fase termina con el gate de calidad del fork (tipos, lint, tests) y sin commit hasta que el usuario lo permita.

## 10. Puntos abiertos para el plan (a comprobar en el código antes de implementar)

- Si el editor markdown de Orca admite imágenes pegadas; si no, uno mínimo.
- Cómo crear y editar una automatización desde main (propiedad, bot destino, prompt) sin pasar por la CLI.
- Qué API expone el fin de un run (`completionWatcher` / estado final) para avanzar la cola.
- Dónde se enumeran las fuentes en la interfaz de automatizaciones (selector y filtros) para añadir `board`.
- Si `Automation.on` tiene límites o validaciones que choquen con un disparador sin `filters` de nube.
