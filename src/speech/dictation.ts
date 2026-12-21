/** Minimal typing for the (still prefixed in Chromium) Web Speech API recognition object. */
interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function dictationSupported(): boolean {
  return ctor() !== undefined;
}

export interface DictationHandlers {
  onText: (finalText: string) => void;
  onEnd: () => void;
  onError: (code: string) => void;
}

/**
 * Starts browser speech recognition. The browser (not PO Pocket) sends the audio to its speech
 * service — Google's servers in Chrome — which is why the UI asks for consent first.
 * Returns a function that stops listening.
 */
export function startDictation(lang: string, h: DictationHandlers): () => void {
  const Ctor = ctor();
  if (!Ctor) {
    h.onError('unsupported');
    return () => {};
  }
  const rec = new Ctor();
  rec.lang = lang === 'fr' ? 'fr-FR' : 'en-US';
  rec.interimResults = false;
  rec.continuous = false;
  rec.onresult = (e) => {
    let text = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r?.isFinal) text += r[0].transcript;
    }
    if (text.trim()) h.onText(text.trim());
  };
  rec.onerror = (e) => h.onError(e.error);
  rec.onend = () => h.onEnd();
  rec.start();
  return () => rec.stop();
}

/** Appends dictated text to an existing field value with sensible spacing. */
export function appendDictation(current: string, dictated: string): string {
  if (!current.trim()) return dictated.charAt(0).toUpperCase() + dictated.slice(1);
  return `${current.replace(/\s+$/, '')} ${dictated}`;
}
