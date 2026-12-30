import React, { useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut, Grid, Lock, Unlock, Save } from 'lucide-react';
import { UpdatePlacementInput } from '@webar/shared';

interface Props {
  imageUrl: string;
  videoUrl: string | null;
  imageWidth: number;
  imageHeight: number;
  initialConfig: UpdatePlacementInput;
  onSave: (config: UpdatePlacementInput) => Promise<void>;
  saving?: boolean;
}

export function PlacementEditor({
  imageUrl,
  videoUrl,
  imageWidth,
  imageHeight,
  initialConfig,
  onSave,
  saving,
}: Props) {
  const [cfg, setCfg] = useState<UpdatePlacementInput>(initialConfig);
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  const dragState = useRef<{
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    startCfg: UpdatePlacementInput;
  } | null>(null);

  const handlePointerDown = (
    e: React.PointerEvent,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragState.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCfg: { ...cfg },
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragState.current.startX) / rect.width;
    const dy = (e.clientY - dragState.current.startY) / rect.height;
    const s = dragState.current.startCfg;
    const mode = dragState.current.mode;

    if (mode === 'move') {
      const nextX = Math.max(0, Math.min(1 - s.normWidth, s.normX + dx));
      const nextY = Math.max(0, Math.min(1 - s.normHeight, s.normY + dy));
      setCfg((prev) => ({
        ...prev,
        normX: Number(nextX.toFixed(4)),
        normY: Number(nextY.toFixed(4)),
      }));
      return;
    }

    let nextX = s.normX;
    let nextY = s.normY;
    let nextW = s.normWidth;
    let nextH = s.normHeight;

    if (mode.includes('e')) {
      nextW = Math.max(0.08, Math.min(1 - s.normX, s.normWidth + dx));
    }
    if (mode.includes('w')) {
      const maxDx = s.normWidth - 0.08;
      const clampedDx = Math.max(-s.normX, Math.min(maxDx, dx));
      nextX = s.normX + clampedDx;
      nextW = s.normWidth - clampedDx;
    }
    if (mode.includes('s')) {
      nextH = Math.max(0.08, Math.min(1 - s.normY, s.normHeight + dy));
    }
    if (mode.includes('n')) {
      const maxDy = s.normHeight - 0.08;
      const clampedDy = Math.max(-s.normY, Math.min(maxDy, dy));
      nextY = s.normY + clampedDy;
      nextH = s.normHeight - clampedDy;
    }

    if (s.aspectLocked && s.normWidth > 0) {
      const ratio = s.normHeight / s.normWidth;
      nextH = Math.max(0.08, Math.min(1 - nextY, nextW * ratio));
    }

    setCfg((prev) => ({
      ...prev,
      normX: Number(nextX.toFixed(4)),
      normY: Number(nextY.toFixed(4)),
      normWidth: Number(nextW.toFixed(4)),
      normHeight: Number(nextH.toFixed(4)),
    }));
  };

  const handlePointerUp = () => {
    dragState.current = null;
  };

  const resetPosition = () => {
    setCfg((prev) => ({
      ...prev,
      normX: 0.1,
      normY: 0.1,
      normWidth: 0.8,
      normHeight: 0.45,
      rotationDeg: 0,
      scale: 1,
    }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Canvas Area */}
      <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.1, Number((z - 0.2).toFixed(1))))}
              className="p-1.5 rounded border border-slate-200 hover:bg-slate-50"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-medium text-slate-600 w-14 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Number((z + 0.25).toFixed(2)))}
              className="p-1.5 rounded border border-slate-200 hover:bg-slate-50"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              className={`p-1.5 rounded border ${
                showGrid ? 'border-blue-500 bg-blue-50 text-blue-600' : 'border-slate-200'
              }`}
              title="Toggle Grid"
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setCfg((prev) => ({
                  ...prev,
                  normX: 0,
                  normY: 0,
                  normWidth: 1,
                  normHeight: 1,
                  rotationDeg: 0,
                  scale: 1,
                }))
              }
              className="px-2.5 py-1.5 text-xs font-medium rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
            >
              Fit to Frame
            </button>
            <button
              type="button"
              onClick={resetPosition}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded border border-slate-200 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
          <span className="text-xs text-slate-500">
            Reference: {imageWidth} × {imageHeight}px
          </span>
        </div>

        <div className="overflow-auto flex justify-center bg-slate-100 rounded p-4 min-h-[460px]">
          <div
            ref={containerRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              width: `${360 * zoom}px`,
              aspectRatio: `${imageWidth} / ${imageHeight}`,
            }}
            className="relative bg-white shadow-sm select-none overflow-hidden"
          >
            <img
              src={imageUrl}
              alt="Invitation Reference"
              className="w-full h-full object-contain pointer-events-none"
            />

            {showGrid && (
              <div
                className="absolute inset-0 pointer-events-none opacity-30"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #3b82f6 1px, transparent 1px), linear-gradient(to bottom, #3b82f6 1px, transparent 1px)',
                  backgroundSize: '10% 10%',
                }}
              />
            )}

            {/* Draggable Video Frame */}
            <div
              onPointerDown={(e) => handlePointerDown(e, 'move')}
              style={{
                left: `${cfg.normX * 100}%`,
                top: `${cfg.normY * 100}%`,
                width: `${cfg.normWidth * 100}%`,
                height: `${cfg.normHeight * 100}%`,
                transform: `rotate(${cfg.rotationDeg}deg) scale(${cfg.scale})`,
              }}
              className="absolute border-2 border-blue-600 bg-blue-500/20 cursor-move group"
            >
              {videoUrl ? (
                <video
                  src={videoUrl}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className={`w-full h-full pointer-events-none ${
                    cfg.fitMode === 'COVER' ? 'object-cover' : 'object-contain'
                  }`}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs font-medium text-blue-900">
                  Video Frame
                </div>
              )}

              {/* 4-Corner Resize Handles */}
              <div
                onPointerDown={(e) => handlePointerDown(e, 'nw')}
                className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 bg-blue-600 border-2 border-white rounded-sm cursor-nwse-resize"
              />
              <div
                onPointerDown={(e) => handlePointerDown(e, 'ne')}
                className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-blue-600 border-2 border-white rounded-sm cursor-nesw-resize"
              />
              <div
                onPointerDown={(e) => handlePointerDown(e, 'sw')}
                className="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 bg-blue-600 border-2 border-white rounded-sm cursor-nesw-resize"
              />
              <div
                onPointerDown={(e) => handlePointerDown(e, 'se')}
                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-blue-600 border-2 border-white rounded-sm cursor-nwse-resize"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Inspector Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <h3 className="font-semibold text-sm text-slate-900">Placement & Playback</h3>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600">X (norm)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="1"
              value={cfg.normX}
              onChange={(e) => setCfg({ ...cfg, normX: Number(e.target.value) })}
              className="w-full border border-slate-300 rounded px-2 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600">Y (norm)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="1"
              value={cfg.normY}
              onChange={(e) => setCfg({ ...cfg, normY: Number(e.target.value) })}
              className="w-full border border-slate-300 rounded px-2 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600">Width (norm)</span>
            <input
              type="number"
              step="0.01"
              min="0.05"
              max="1"
              value={cfg.normWidth}
              onChange={(e) => setCfg({ ...cfg, normWidth: Number(e.target.value) })}
              className="w-full border border-slate-300 rounded px-2 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600">Height (norm)</span>
            <input
              type="number"
              step="0.01"
              min="0.05"
              max="1"
              value={cfg.normHeight}
              onChange={(e) => setCfg({ ...cfg, normHeight: Number(e.target.value) })}
              className="w-full border border-slate-300 rounded px-2 py-1.5"
            />
          </label>
          <label className="space-y-1 col-span-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Video Rotation (°)</span>
              <div className="flex gap-1">
                {[-90, 90, 180, 0].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() =>
                      setCfg((prev) => ({
                        ...prev,
                        rotationDeg: deg === 0 ? 0 : ((prev.rotationDeg + deg + 360) % 360),
                      }))
                    }
                    className="px-1.5 py-0.5 text-[10px] border border-slate-300 rounded hover:bg-slate-100"
                  >
                    {deg === 0 ? '0°' : deg > 0 ? `+${deg}°` : `${deg}°`}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              step="1"
              min="-360"
              max="360"
              value={cfg.rotationDeg}
              onChange={(e) => setCfg({ ...cfg, rotationDeg: Number(e.target.value) })}
              className="w-full border border-slate-300 rounded px-2 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600">Scale</span>
            <input
              type="number"
              step="0.05"
              min="0.05"
              value={cfg.scale}
              onChange={(e) => setCfg({ ...cfg, scale: Number(e.target.value) })}
              className="w-full border border-slate-300 rounded px-2 py-1.5"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => setCfg({ ...cfg, aspectLocked: !cfg.aspectLocked })}
          className="w-full flex items-center justify-center gap-2 py-1.5 text-xs border border-slate-300 rounded hover:bg-slate-50"
        >
          {cfg.aspectLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          {cfg.aspectLocked ? 'Aspect Ratio Locked' : 'Aspect Ratio Unlocked'}
        </button>

        <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
          <label className="block space-y-1">
            <span className="text-slate-600">Video Fit Mode</span>
            <select
              value={cfg.fitMode}
              onChange={(e) => setCfg({ ...cfg, fitMode: e.target.value as any })}
              className="w-full border border-slate-300 rounded px-2 py-1.5"
            >
              <option value="CONTAIN">Contain (Preserve Aspect)</option>
              <option value="COVER">Cover</option>
              <option value="CUSTOM_CROP">Custom Crop</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-slate-600">When Tracking Lost</span>
            <select
              value={cfg.trackingLostBehavior}
              onChange={(e) => setCfg({ ...cfg, trackingLostBehavior: e.target.value as any })}
              className="w-full border border-slate-300 rounded px-2 py-1.5"
            >
              <option value="PAUSE">Pause Video</option>
              <option value="HIDE">Hide Video</option>
              <option value="KEEP_PLAYING">Keep Playing</option>
            </select>
          </label>

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-600">Autoplay</span>
            <input
              type="checkbox"
              checked={cfg.autoplay}
              onChange={(e) => setCfg({ ...cfg, autoplay: e.target.checked })}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Muted by Default (iOS/Android)</span>
            <input
              type="checkbox"
              checked={cfg.mutedByDefault}
              onChange={(e) => setCfg({ ...cfg, mutedByDefault: e.target.checked })}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Loop Video</span>
            <input
              type="checkbox"
              checked={cfg.loop}
              onChange={(e) => setCfg({ ...cfg, loop: e.target.checked })}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => onSave(cfg)}
          className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 rounded-md disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Placement'}
        </button>
      </div>
    </div>
  );
}
