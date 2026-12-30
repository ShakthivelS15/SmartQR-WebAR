import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Volume2, VolumeX, Camera, RefreshCw } from 'lucide-react';
import { normalizedToMindARPlane } from '@webar/shared';

interface PublicArConfig {
  invitation: {
    id: string;
    title: string;
    customerName: string;
    eventVenue?: string;
  };
  assets: {
    mindFileUrl: string;
    videoUrl: string;
    previewImageUrl: string;
  };
  imageAspectRatio: number;
  videoAspectRatio: number;
  placement: {
    normX: number;
    normY: number;
    normWidth: number;
    normHeight: number;
    rotationDeg: number;
    scale: number;
    fitMode?: 'CONTAIN' | 'COVER' | 'CUSTOM_CROP';
    autoplay: boolean;
    mutedByDefault: boolean;
    loop: boolean;
    trackingLostBehavior: 'PAUSE' | 'HIDE' | 'KEEP_PLAYING';
  };
}

function trackEvent(invitationId: string, eventType: string) {
  const ua = navigator.userAgent;
  const deviceType = /Mobi|Android|iPhone|iPad/i.test(ua) ? 'Mobile' : 'Desktop';
  const browser = /Safari/i.test(ua) && !/Chrome/i.test(ua) ? 'Safari' : /Chrome/i.test(ua) ? 'Chrome' : 'Other';

  fetch('/api/public/analytics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invitationId, eventType, deviceType, browser }),
  }).catch(() => {});
}

export function CustomerArPage() {
  const { slug } = useParams<{ slug: string }>();
  const [config, setConfig] = useState<PublicArConfig | null>(null);
  const [error, setError] = useState('');
  const [started, setStarted] = useState(false);
  const [trackingFound, setTrackingFound] = useState(false);
  const [muted, setMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sceneRef = useRef<any>(null);

  useEffect(() => {
    fetch(`/api/public/ar/${slug}`)
      .then((r) => {
        if (!r.ok) throw new Error('Invitation not found or not published');
        return r.json();
      })
      .then((data: PublicArConfig) => {
        setConfig(data);
        setMuted(data.placement?.mutedByDefault ?? true);
        trackEvent(data.invitation.id, 'QR_SCAN');
      })
      .catch((e) => setError(e.message));

    return () => {
      // Stop active camera streams when exiting
      const videoEls = document.querySelectorAll('video');
      videoEls.forEach((v) => {
        const stream = v.srcObject as MediaStream | null;
        stream?.getTracks().forEach((t) => t.stop());
      });
    };
  }, [slug]);

  useEffect(() => {
    if (!started || !config) return;
    const sceneEl = sceneRef.current;
    if (!sceneEl) return;

    const onArReady = () => trackEvent(config.invitation.id, 'AR_INIT_SUCCESS');
    const onArError = () => {
      trackEvent(config.invitation.id, 'AR_INIT_FAIL');
      setError('Camera permission denied or AR initialization failed.');
    };

    sceneEl.addEventListener('arReady', onArReady);
    sceneEl.addEventListener('arError', onArError);

    const targetEl = sceneEl.querySelector('[mindar-image-target]');
    const onFound = () => {
      setTrackingFound(true);
      trackEvent(config.invitation.id, 'TARGET_FOUND');
      if (videoRef.current && config.placement.autoplay) {
        videoRef.current.play().catch(() => {});
        trackEvent(config.invitation.id, 'VIDEO_PLAY');
      }
    };
    const onLost = () => {
      setTrackingFound(false);
      trackEvent(config.invitation.id, 'TARGET_LOST');
      if (videoRef.current && config.placement.trackingLostBehavior === 'PAUSE') {
        videoRef.current.pause();
      }
    };

    targetEl?.addEventListener('targetFound', onFound);
    targetEl?.addEventListener('targetLost', onLost);

    return () => {
      sceneEl.removeEventListener('arReady', onArReady);
      sceneEl.removeEventListener('arError', onArError);
      targetEl?.removeEventListener('targetFound', onFound);
      targetEl?.removeEventListener('targetLost', onLost);
    };
  }, [started, config]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-white">
        <p className="text-sm text-red-400 mb-4">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 rounded-md text-sm"
        >
          <RefreshCw className="w-4 h-4" /> Retry
        </button>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white text-sm">
        Loading AR Invitation...
      </div>
    );
  }

  if (!started) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-white">
        <img
          src={config.assets.previewImageUrl}
          alt={config.invitation.title}
          className="w-44 rounded-lg shadow-lg mb-6 border border-white/10"
        />
        <h1 className="text-xl font-semibold mb-1">{config.invitation.title}</h1>
        <p className="text-sm text-slate-300 mb-6 max-w-xs">
          Point your camera at the printed invitation card to experience the AR video.
        </p>
        <button
          onClick={() => setStarted(true)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-3 rounded-full text-sm shadow-lg"
        >
          <Camera className="w-4 h-4" /> Start AR Experience
        </button>
      </div>
    );
  }

  const plane = normalizedToMindARPlane(config.placement, config.imageAspectRatio);

  return (
    <div className="fixed inset-0 bg-black overflow-hidden">
      {/* Top HUD */}
      <div className="fixed top-4 inset-x-4 z-20 flex items-center justify-between pointer-events-none">
        <div className="bg-black/60 backdrop-blur text-white text-xs px-3 py-1.5 rounded-full">
          {trackingFound ? 'Invitation Recognized' : 'Point camera at invitation'}
        </div>
        <button
          onClick={() => {
            const next = !muted;
            setMuted(next);
            if (videoRef.current) videoRef.current.muted = next;
          }}
          className="pointer-events-auto bg-black/60 backdrop-blur text-white p-2 rounded-full"
          aria-label="Toggle Audio"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* MindAR + A-Frame Scene */}
      <a-scene
        ref={sceneRef}
        mindar-image={`imageTargetSrc: ${config.assets.mindFileUrl}; autoStart: true; uiScanning: no;`}
        color-space="sRGB"
        renderer="colorManagement: true, physicallyCorrectLights"
        vr-mode-ui="enabled: false"
        device-orientation-permission-ui="enabled: false"
      >
        <a-assets>
          <video
            id="ar-video"
            ref={videoRef}
            src={config.assets.videoUrl}
            preload="auto"
            loop={config.placement.loop}
            muted={muted}
            playsInline
            crossOrigin="anonymous"
          />
        </a-assets>

        <a-camera position="0 0 0" look-controls="enabled: false"></a-camera>

        <a-entity mindar-image-target="targetIndex: 0">
          <a-video
            src="#ar-video"
            position={`${plane.position.x} ${plane.position.y} ${plane.position.z}`}
            width={plane.width}
            height={plane.height}
            rotation={`0 0 ${plane.rotationZ}`}
          ></a-video>
        </a-entity>
      </a-scene>
    </div>
  );
}
