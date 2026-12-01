/** All Web Speech access is lazy so server rendering and unsupported devices work. */
export function availableVoices(): SpeechSynthesisVoice[] {
  return typeof window !== "undefined" && window.speechSynthesis
    ? window.speechSynthesis.getVoices()
    : [];
}

let cancelCurrent: (() => void) | undefined;

export function stopSpeaking() {
  cancelCurrent?.();
}

export function say(text: string, lang = "es-MX", rate = 1, preferredVoice?: string): Promise<void> {
  if (typeof window === "undefined" || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    return Promise.reject(new Error("Spoken audio is unavailable in this browser."));
  }
  stopSpeaking();
  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = availableVoices();
  const language = lang.toLowerCase().split("-")[0];
  const matchesLanguage = (voice: SpeechSynthesisVoice) => voice.lang.toLowerCase().split(/[-_]/)[0] === language;
  const chosen = voices.find(voice => voice.voiceURI === preferredVoice && matchesLanguage(voice))
    ?? voices.find(voice => voice.lang.toLowerCase().replace("_", "-") === lang.toLowerCase())
    ?? voices.find(matchesLanguage);
  if (chosen) utterance.voice = chosen;
  utterance.lang = chosen?.lang ?? lang;
  utterance.rate = Math.max(0.5, Math.min(1.6, rate));

  return new Promise((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (cancelCurrent === cancel) cancelCurrent = undefined;
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => {
      finish();
      synth.cancel();
    };
    cancelCurrent = cancel;
    utterance.onend = () => finish();
    utterance.onerror = event => {
      if (event.error === "canceled" || event.error === "interrupted") finish();
      else finish(new Error("Speech playback stopped. Check your device voice settings and resume the lesson."));
    };
    timer = setTimeout(() => {
      finish(new Error("The device voice stopped responding. Return to this screen and resume."));
      synth.cancel();
    }, Math.max(20000, text.length * 350 / utterance.rate));
    try { synth.speak(utterance); }
    catch { finish(new Error("Your device could not start spoken audio.")); }
  });
}

type RecognitionEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; abort(): void;
}
type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function dictate(onText: (s: string) => void, onError: (s: string) => void, lang = "es-MX", onEnd?: () => void): () => void {
  const browser = typeof window !== "undefined" ? window as RecognitionWindow : undefined;
  const Constructor = browser?.SpeechRecognition ?? browser?.webkitSpeechRecognition;
  if (!Constructor) {
    onError("Dictation is unavailable here. Type your answer or use your keyboard microphone.");
    onEnd?.();
    return () => {};
  }
  const recognition = new Constructor();
  recognition.lang = lang;
  recognition.interimResults = false;
  recognition.continuous = false;
  recognition.onresult = event => {
    const words = Array.from(event.results, result => result[0]?.transcript ?? "").join(" ").trim();
    if (words) onText(words);
  };
  recognition.onerror = ({ error }) => {
    if (error === "aborted") return;
    const messages: Record<string, string> = {
      "not-allowed": "Microphone access was declined. You can type your answer.",
      "no-speech": "No speech was detected. Try again or type your answer.",
      "network": "Dictation needs a connection on this device. You can type your answer."
    };
    onError(messages[error] ?? "Dictation stopped. Try again or use the text field.");
  };
  recognition.onend = () => onEnd?.();
  try { recognition.start(); }
  catch { onError("Your device could not start dictation. Use the text field."); onEnd?.(); }
  return () => {
    recognition.onresult = recognition.onerror = recognition.onend = null;
    recognition.abort();
  };
}
