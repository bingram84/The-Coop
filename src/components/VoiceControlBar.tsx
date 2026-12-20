import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Volume2, X } from 'lucide-react';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionInstance;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function VoiceCommandDrawer({
  open,
  onClose,
  onCommand,
  lastReply,
}: {
  open: boolean;
  onClose: () => void;
  onCommand: (transcript: string) => void;
  lastReply: string;
}) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const supported = Boolean(getSpeechCtor());

  useEffect(() => {
    if (!open && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setListening(false);
    }
  }, [open]);

  const toggleListen = () => {
    setErrorMsg('');
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // Ignore stop error
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setErrorMsg('Microphone speech recognition is not supported in this browser. Type a command below to test.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        let interim = '';
        let finalStr = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalStr += chunk;
          } else {
            interim += chunk;
          }
        }
        setTranscript(finalStr || interim);
        if (finalStr.trim()) {
          onCommand(finalStr.trim());
        }
      };
      rec.onerror = (ev) => {
        setErrorMsg(
          ev.error === 'not-allowed'
            ? 'Microphone permission denied. Allow mic access or type a command below.'
            : `Voice error: ${ev.error}`
        );
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recRef.current = rec;
      rec.start();
      setTranscript('');
      setListening(true);
    } catch {
      setErrorMsg('Could not start microphone recognition. Use the command box below instead.');
      setListening(false);
    }
  };

  if (!open) return null;

  const samples = [
    'Log 12 eggs from Layer Tractor',
    'Refill 50 pounds feed in Broiler House',
    'Read status',
    'Open family tree',
    'Mark tractor done',
  ];

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/35 sm:hidden" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 sm:inset-auto sm:bottom-4 sm:right-4 z-50 w-full sm:w-[400px] bg-white border-t sm:border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl p-5 pb-safe sm:pb-5 shadow-xl space-y-4">
        <div className="w-10 h-1.5 bg-[#CBD5E1] rounded-full mx-auto -mt-1 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold font-display text-[#0F172A]">Hands-Free Voice Control</h3>
            <p className="text-xs text-[#475569] mt-0.5">
              {supported ? 'Tap microphone to speak a coop command.' : 'Speech API unavailable here — type a phrase below.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -mr-2 -mt-1 flex items-center justify-center text-[#475569] hover:text-[#0F172A] rounded-lg cursor-pointer"
            aria-label="Close voice panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleListen}
            className={`flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-medium rounded-xl active:scale-[0.98] transition-all cursor-pointer ${
              listening
                ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                : 'bg-[#166534] text-white hover:bg-[#14532D]'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {listening ? 'Stop Listening' : 'Tap to Speak'}
          </button>
        </div>

        {transcript && (
          <div className="p-3 bg-[#F8FAFC] rounded-xl text-sm text-[#0F172A]">
            <span className="text-xs text-[#475569] block mb-0.5">Heard:</span>
            &ldquo;{transcript}&rdquo;
          </div>
        )}

        {lastReply && (
          <div className="flex items-start gap-2 p-3 bg-[#F0FDF4] rounded-xl text-xs text-[#166534]">
            <Volume2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{lastReply}</span>
          </div>
        )}

        {errorMsg && <p className="text-xs text-[#B91C1C]">{errorMsg}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!textInput.trim()) return;
            setTranscript(textInput.trim());
            onCommand(textInput.trim());
            setTextInput('');
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Or type a voice phrase..."
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#166534]/30 focus:border-[#166534]"
          />
          <button
            type="submit"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#0F172A] text-white rounded-xl hover:bg-[#2A3831] cursor-pointer"
            aria-label="Run command"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="space-y-1.5">
          <p className="text-xs text-[#475569]">Quick phrases</p>
          <div className="flex flex-wrap gap-1.5">
            {samples.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setTranscript(s);
                  onCommand(s);
                }}
                className="px-3 py-2 text-xs bg-[#F8FAFC] hover:bg-[#F0FDF4] hover:text-[#166534] text-[#475569] rounded-lg transition-colors cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
