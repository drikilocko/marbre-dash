import { Camera, CameraOff, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

export const QR_INPUT_ID = 'hr-badge-input';

function getDetector(): BarcodeDetectorCtor | null {
  const w = window as unknown as { BarcodeDetector?: BarcodeDetectorCtor };
  return w.BarcodeDetector ?? null;
}

/**
 * Saisie d'un badge QR : douchette USB / clavier (le code arrive suivi d'Entrée),
 * ou caméra du téléphone / webcam quand le navigateur sait lire les QR (BarcodeDetector).
 */
export function QrScanner({ onCode, busy }: { onCode: (code: string) => void; busy?: boolean }) {
  const [value, setValue] = useState('');
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const supported =
    typeof window !== 'undefined' &&
    getDetector() !== null &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (!camera) return;
    const Detector = getDetector();
    if (!Detector) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let last = '';
    const detector = new Detector({ formats: ['qr_code', 'code_128'] });
    const loop = async () => {
      const video = videoRef.current;
      if (stopped || !video) return;
      try {
        if (video.readyState >= 2) {
          const codes = await detector.detect(video);
          const code = codes[0]?.rawValue;
          if (code && code !== last) {
            last = code;
            onCode(code);
            window.setTimeout(() => (last = ''), 2500);
          }
        }
      } catch {
        // image non exploitable : on réessaie à la prochaine image
      }
      window.setTimeout(() => void loop(), 300);
    };
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play();
        }
        void loop();
      })
      .catch(() => {
        setCameraError('Caméra indisponible ou refusée.');
        setCamera(false);
      });
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera, onCode]);

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!value.trim()) return;
          onCode(value);
          setValue('');
        }}
      >
        <Input
          id={QR_INPUT_ID}
          icon={QrCode}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Scanner le badge ou taper le matricule (ART-001)"
          aria-label="Code du badge"
          autoComplete="off"
        />
        <Button type="submit" variant="outline" loading={busy}>
          Valider
        </Button>
        {supported && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={camera ? 'Arrêter la caméra' : 'Scanner avec la caméra'}
            onClick={() => setCamera((c) => !c)}
          >
            {camera ? <CameraOff /> : <Camera />}
          </Button>
        )}
      </form>
      {camera && (
        <video
          ref={videoRef}
          muted
          playsInline
          className="aspect-video w-full max-w-md rounded-card border border-border bg-muted object-cover"
        />
      )}
      {cameraError && <p className="text-xs text-danger">{cameraError}</p>}
    </div>
  );
}
