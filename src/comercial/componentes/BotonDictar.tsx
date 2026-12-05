import { useEffect, useRef, useState } from 'react';
import { Icono } from '../../components/Icono';

// Reconocimiento de voz del navegador (Chrome en Android). No está en los tipos estándar de TypeScript.
interface ResultadoVoz {
  isFinal: boolean;
  0: { transcript: string };
}
interface EventoVoz {
  resultIndex: number;
  results: ArrayLike<ResultadoVoz>;
}
interface Reconocedor {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: EventoVoz) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type ConstructorReconocedor = new () => Reconocedor;

export function reconocedorDisponible(): ConstructorReconocedor | undefined {
  const w = window as unknown as { SpeechRecognition?: ConstructorReconocedor; webkitSpeechRecognition?: ConstructorReconocedor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const ERRORES: Record<string, string> = {
  'not-allowed': 'Permiso de micrófono denegado. Actívalo en los ajustes del navegador para esta web.',
  'service-not-allowed': 'Permiso de micrófono denegado. Actívalo en los ajustes del navegador para esta web.',
  'no-speech': 'No te he oído. Toca «Dictar» y habla otra vez.',
  network: 'El dictado necesita conexión a internet.',
  'audio-capture': 'No se encuentra el micrófono.',
};

/** Une el texto dictado al que ya había, con un espacio y la primera letra en mayúscula si empieza frase. */
export function unirDictado(previo: string, dictado: string): string {
  const d = dictado.trim();
  if (!d) return previo;
  const base = previo.trimEnd();
  const inicioFrase = base === '' || /[.!?]$/.test(base);
  const texto = inicioFrase ? d.charAt(0).toUpperCase() + d.slice(1) : d;
  return base ? `${base} ${texto}` : texto;
}

/**
 * Botón «Dictar» para dictar en vez de escribir. El texto reconocido se añade al final del campo.
 * Si el navegador no tiene dictado, no se muestra (queda el micrófono del teclado).
 */
export function BotonDictar({ texto, onTexto }: { texto: string; onTexto: (t: string) => void }) {
  const Constructor = reconocedorDisponible();
  const [escuchando, setEscuchando] = useState(false);
  const [provisional, setProvisional] = useState('');
  const [error, setError] = useState('');
  const rec = useRef<Reconocedor | null>(null);
  // El texto puede cambiar mientras se dicta: se guarda el último.
  const textoRef = useRef(texto);
  textoRef.current = texto;

  useEffect(() => () => rec.current?.stop(), []);

  if (!Constructor) return null;

  const empezar = () => {
    setError('');
    const r = new Constructor();
    r.lang = 'es-ES';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let finales = '';
      let parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finales += res[0].transcript;
        else parcial += res[0].transcript;
      }
      if (finales) {
        textoRef.current = unirDictado(textoRef.current, finales);
        onTexto(textoRef.current);
      }
      setProvisional(parcial);
    };
    r.onerror = (e) => setError(ERRORES[e.error] ?? (e.error === 'aborted' ? '' : 'No se ha podido usar el dictado.'));
    r.onend = () => {
      setEscuchando(false);
      setProvisional('');
      rec.current = null;
    };
    rec.current = r;
    try {
      r.start();
      setEscuchando(true);
    } catch {
      setError('No se ha podido usar el dictado.');
    }
  };

  return (
    <div className="dictar">
      <button
        type="button"
        className={`boton-dictar ${escuchando ? 'dictando' : ''}`}
        aria-pressed={escuchando}
        onClick={() => (escuchando ? rec.current?.stop() : empezar())}
      >
        {escuchando ? (
          <>
            <Icono nombre="parar" /> Parar dictado
          </>
        ) : (
          <>
            <Icono nombre="dictar" /> Dictar
          </>
        )}
      </button>
      {escuchando && <small className="ayuda" aria-live="polite">{provisional ? `«${provisional}…»` : 'Escuchando… habla ahora.'}</small>}
      {error && <small className="error">{error}</small>}
    </div>
  );
}
