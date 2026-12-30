import { Camera, CameraOff, QrCode, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notify, PageHeader } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useDataSource } from '@/data';
import { parseScannedCode } from '../api/stockLogic';

/** API navigateur BarcodeDetector (Chrome / WebView2 / Android) — absente des types DOM. */
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

function getDetector(): BarcodeDetectorCtor | null {
  const ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  return ctor ?? null;
}

/**
 * Scanner QR : caméra (si l'appareil la propose) ou douchette / saisie clavier.
 * Reconnaît les tranches (TR-…), chutes (CH-…) et blocs (BLC-…).
 */
export default function ScannerPage() {
  const ds = useDataSource();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraSupported = Boolean(getDetector()) && Boolean(navigator.mediaDevices?.getUserMedia);

  const resolve = useCallback(
    async (raw: string) => {
      const value = parseScannedCode(raw);
      if (!value) return;
      setBusy(true);
      try {
        const [slab] = await ds.repo('slabs').list({ where: { code: value }, limit: 1 });
        if (slab) return navigate(`/stock/tranches/${slab.id}`);
        const [offcut] = await ds.repo('offcuts').list({ where: { code: value }, limit: 1 });
        if (offcut) return navigate(`/stock/chutes?matiere=${offcut.material_id}`);
        const [block] = await ds.repo('blocks').list({ where: { code: value }, limit: 1 });
        if (block) return navigate('/stock/tranches?vue=blocs');
        notify.info('Code inconnu', `Aucune tranche, chute ou bloc « ${value} ».`);
      } catch (e) {
        notify.error(e);
      } finally {
        setBusy(false);
      }
    },
    [ds, navigate],
  );

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamera(false);
  }, []);

  useEffect(() => {
    if (!camera) return;
    const Detector = getDetector();
    if (!Detector) return;
    const detector = new Detector({ formats: ['qr_code'] });
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        const tick = async () => {
          if (cancelled) return;
          try {
            const found = await detector.detect(video);
            if (found[0]?.rawValue) {
              stop();
              void resolve(found[0].rawValue);
              return;
            }
          } catch {
            /* image pas encore prête */
          }
          timer = setTimeout(() => void tick(), 300);
        };
        void tick();
      } catch (e) {
        notify.error(e, 'Caméra indisponible');
        setCamera(false);
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [camera, resolve, stop]);

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader
        title="Scanner un QR code"
        description="Tranche, chute ou bloc : visez l'étiquette ou tapez le code."
        icon={QrCode}
        primaryAction={
          cameraSupported
            ? {
                label: camera ? 'Arrêter la caméra' : 'Ouvrir la caméra',
                icon: camera ? CameraOff : Camera,
                onClick: () => (camera ? stop() : setCamera(true)),
              }
            : undefined
        }
      />
      <Card className="flex flex-col gap-4 p-5">
        {camera && (
          <video
            ref={videoRef}
            className="aspect-square w-full rounded-control bg-muted object-cover"
            muted
            playsInline
            aria-label="Aperçu de la caméra"
          />
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void resolve(code);
          }}
          className="flex flex-col gap-3"
        >
          <Input
            icon={Search}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="TR-00012, CH-0004, BLC-003…"
            aria-label="Code scanné"
            className="h-14 text-lg"
          />
          <Button type="submit" size="xl" variant="secondary" loading={busy} disabled={!code.trim()}>
            Rechercher
          </Button>
        </form>
        {!cameraSupported && (
          <p className="text-xs text-muted-foreground">
            La caméra n'est pas prise en charge ici : utilisez une douchette USB ou saisissez le code.
          </p>
        )}
      </Card>
    </div>
  );
}
