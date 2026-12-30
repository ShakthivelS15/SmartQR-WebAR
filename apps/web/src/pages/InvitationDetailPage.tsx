import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Upload, QrCode, Globe, Download, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { PlacementEditor } from '../components/PlacementEditor';
import { UpdatePlacementInput } from '@webar/shared';

export function InvitationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [uploadMsg, setUploadMsg] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['invitation', id],
    queryFn: () => apiFetch<{ invitation: any; mediaUrls: Record<string, string | null> }>(`/api/invitations/${id}`),
  });

  const uploadFile = async (endpoint: string, file: File, label: string) => {
    setUploadMsg(`Uploading ${label}...`);
    const fd = new FormData();
    fd.append('file', file);
    await apiFetch(endpoint, { method: 'POST', body: fd });
    setUploadMsg(`${label} uploaded.`);
    qc.invalidateQueries({ queryKey: ['invitation', id] });
  };

  const placementMutation = useMutation({
    mutationFn: (cfg: UpdatePlacementInput) =>
      apiFetch(`/api/invitations/${id}/placement`, {
        method: 'PUT',
        body: JSON.stringify(cfg),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invitation', id] }),
  });

  const qrMutation = useMutation({
    mutationFn: () => apiFetch(`/api/invitations/${id}/qr`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invitation', id] }),
  });

  const publishMutation = useMutation({
    mutationFn: (publish: boolean) =>
      apiFetch(`/api/invitations/${id}/publish`, {
        method: 'POST',
        body: JSON.stringify({ publish }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invitation', id] }),
  });

  if (isLoading || !data) {
    return <div className="text-sm text-slate-500">Loading invitation...</div>;
  }

  const { invitation, mediaUrls } = data;
  const isPublished = invitation.status === 'PUBLISHED';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/admin/invitations" className="p-1.5 rounded border border-slate-200 hover:bg-white">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">{invitation.title}</h1>
            <p className="text-xs text-slate-500">
              {invitation.customerName} • {invitation.physicalWidthIn} × {invitation.physicalHeightIn} in • Slug:{' '}
              <code>{invitation.slug}</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isPublished && (
            <a
              href={`/ar/${invitation.slug}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 text-sm border border-blue-200 bg-blue-50 text-blue-700 rounded-md hover:bg-blue-100"
            >
              Open AR Experience
            </a>
          )}
          <button
            onClick={() => publishMutation.mutate(!isPublished)}
            disabled={publishMutation.isPending}
            className={`flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-md text-white ${
              isPublished ? 'bg-slate-700 hover:bg-slate-800' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <Globe className="w-4 h-4" />
            {isPublished ? 'Unpublish' : 'Publish AR'}
          </button>
        </div>
      </div>

      {uploadMsg && (
        <div className="p-2.5 text-xs bg-blue-50 border border-blue-200 text-blue-800 rounded">
          {uploadMsg}
        </div>
      )}

      {/* Media & MindAR Target Uploads */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Reference Image */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-900">1. Reference Image</span>
            {invitation.image && <CheckCircle2 className="w-4 h-4 text-green-600" />}
          </div>
          <p className="text-xs text-slate-500">JPEG, PNG, or WebP of the printed card.</p>
          {invitation.image && (
            <div className="text-xs text-slate-600">
              {invitation.image.width} × {invitation.image.height}px
            </div>
          )}
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Upload Image
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadFile(`/api/media/invitations/${id}/image`, f, 'Reference Image');
              }}
            />
          </label>
        </div>

        {/* MP4 Video */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-900">2. Assigned Video (MP4)</span>
            {invitation.video && <CheckCircle2 className="w-4 h-4 text-green-600" />}
          </div>
          <p className="text-xs text-slate-500">MP4 video played over the card.</p>
          {invitation.video && (
            <div className="text-xs text-slate-600">
              {invitation.video.width} × {invitation.video.height}px •{' '}
              {invitation.video.durationSec.toFixed(1)}s
            </div>
          )}
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Upload MP4
            <input
              type="file"
              accept="video/mp4"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadFile(`/api/media/invitations/${id}/video`, f, 'Video');
              }}
            />
          </label>
        </div>

        {/* MindAR .mind Target */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-900">3. MindAR Target (.mind)</span>
            {invitation.arTarget?.mindFileKey && <CheckCircle2 className="w-4 h-4 text-green-600" />}
          </div>
          <p className="text-xs text-slate-500">
            Status: {invitation.arTarget?.status || 'NOT_STARTED'}
            {invitation.arTarget?.qualityScore != null &&
              ` • Quality: ${Math.round(invitation.arTarget.qualityScore * 100)}%`}
          </p>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Upload .mind File
            <input
              type="file"
              accept=".mind"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadFile(`/api/media/invitations/${id}/mind-target`, f, 'MindAR Target');
              }}
            />
          </label>
        </div>
      </div>

      {/* Visual Video Placement Editor */}
      {mediaUrls.imageUrl && invitation.arConfiguration && (
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Visual Video Placement Editor</h2>
          <PlacementEditor
            imageUrl={mediaUrls.previewUrl || mediaUrls.imageUrl}
            videoUrl={mediaUrls.videoUrl}
            imageWidth={invitation.image.width}
            imageHeight={invitation.image.height}
            initialConfig={invitation.arConfiguration}
            onSave={async (cfg) => {
              await placementMutation.mutateAsync(cfg);
            }}
            saving={placementMutation.isPending}
          />
        </div>
      )}

      {/* QR Code Section */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-600" /> Print-Ready QR Code
          </h2>
          <p className="text-xs text-slate-500">
            Target URL: <code>{invitation.qrCode?.targetUrl || `${window.location.origin}/ar/${invitation.slug}`}</code>
          </p>
          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => qrMutation.mutate()}
              disabled={qrMutation.isPending}
              className="px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded"
            >
              {invitation.qrCode ? 'Regenerate QR' : 'Generate QR'}
            </button>
            {mediaUrls.qrPngUrl && (
              <a
                href={mediaUrls.qrPngUrl}
                download={`${invitation.slug}-qr.png`}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-slate-300 rounded hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> PNG (1200px)
              </a>
            )}
            {mediaUrls.qrSvgUrl && (
              <a
                href={mediaUrls.qrSvgUrl}
                download={`${invitation.slug}-qr.svg`}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-slate-300 rounded hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> SVG (Vector)
              </a>
            )}
          </div>
        </div>
        {mediaUrls.qrPngUrl && (
          <img
            src={mediaUrls.qrPngUrl}
            alt="Invitation QR Code"
            className="w-28 h-28 border border-slate-200 rounded p-1 bg-white"
          />
        )}
      </div>
    </div>
  );
}
