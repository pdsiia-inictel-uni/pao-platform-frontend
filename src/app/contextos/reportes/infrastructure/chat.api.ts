import { Injectable } from '@angular/core';

import { environment } from '../../../../environments/environment';
import { NombreEvento } from '../domain/chat.model';

/** Un evento SSE ya descompuesto. */
export interface EventoSse {
  readonly nombre: NombreEvento;
  readonly datos: any;
}

/**
 * Cliente del chat por Server-Sent Events.
 *
 * <p><strong>`fetch` y no `HttpClient`.</strong> No es preferencia de estilo:
 * `HttpClient` entrega la respuesta cuando ha terminado de llegar. Con él, el
 * usuario vería medio minuto de silencio y luego el texto completo de golpe —el
 * efecto token a token desaparecería en el último tramo, después de haberlo
 * conservado a través de dos servicios (§11.6).
 *
 * <p><strong>`fetch` y tampoco `EventSource`.</strong> La API nativa de SSE solo
 * sabe hacer GET, y esta conversación va por POST con la pregunta en el cuerpo.
 * Meter una pregunta de 2000 caracteres en la URL sería peor por todos lados:
 * límites de longitud, codificación, y la pregunta entera escrita en los logs
 * de acceso de cada salto intermedio.
 */
@Injectable({ providedIn: 'root' })
export class ChatApi {

  /**
   * Abre la conversación y va entregando eventos según llegan.
   *
   * <p>El `AbortSignal` no es opcional en la práctica: sin él, cambiar de vuelo
   * o cerrar el panel dejaría el flujo anterior escribiendo sobre el estado de
   * una conversación que ya no se muestra.
   */
  async *conversar(
    proyectoId: number,
    vueloId: number,
    pregunta: string,
    sesionId: number | null,
    signal: AbortSignal,
  ): AsyncGenerator<EventoSse> {

    const respuesta = await fetch(
      `${environment.apiUrl}/proyectos/${proyectoId}/vuelos/${vueloId}/chat`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({ pregunta, sesionId }),
        signal,
      },
    );

    if (!respuesta.ok || !respuesta.body) {
      // El backend devuelve el contrato de error habitual cuando falla ANTES de
      // empezar el flujo. Una vez empezado ya no puede: entonces el fallo llega
      // como un evento `error`, que es lo que el consumidor debe esperar.
      let mensaje = 'No se pudo iniciar la conversación.';
      try {
        const cuerpo = await respuesta.json();
        mensaje = cuerpo?.message ?? mensaje;
      } catch {
        // Respuesta sin JSON: se queda el mensaje genérico.
      }
      throw new Error(mensaje);
    }

    const lector = respuesta.body.getReader();
    const decodificador = new TextDecoder();
    let pendiente = '';

    try {
      while (true) {
        const { done, value } = await lector.read();
        if (done) {
          break;
        }
        // `stream: true` es imprescindible: un carácter multibyte —cualquier
        // tilde— puede quedar partido entre dos bloques de red, y sin esto se
        // decodificaría como basura justo en mitad de una palabra.
        pendiente += decodificador.decode(value, { stream: true });

        // Los eventos SSE se separan por una línea en blanco. Se procesa solo
        // hasta el último separador completo; lo que quede es un evento a medias
        // que se completará con el siguiente bloque.
        let corte: number;
        while ((corte = pendiente.indexOf('\n\n')) !== -1) {
          const bruto = pendiente.slice(0, corte);
          pendiente = pendiente.slice(corte + 2);

          const evento = this.descomponer(bruto);
          if (evento) {
            yield evento;
          }
        }
      }
    } finally {
      // Libera la conexión aunque el consumidor abandone el generador a medias
      // (un `break` en el for-await, o el componente destruyéndose).
      lector.cancel().catch(() => undefined);
    }
  }

  private descomponer(bruto: string): EventoSse | null {
    let nombre: string | null = null;
    const lineasDeDatos: string[] = [];

    for (const linea of bruto.split('\n')) {
      if (linea.startsWith('event:')) {
        nombre = linea.slice(6).trim();
      } else if (linea.startsWith('data:')) {
        lineasDeDatos.push(linea.slice(5).trimStart());
      }
      // Los comentarios (`:` al inicio) y todo lo demás se ignoran, que es lo
      // que manda la especificación de SSE.
    }

    if (!nombre || lineasDeDatos.length === 0) {
      return null;
    }
    try {
      return { nombre: nombre as NombreEvento, datos: JSON.parse(lineasDeDatos.join('\n')) };
    } catch {
      return null;
    }
  }
}
