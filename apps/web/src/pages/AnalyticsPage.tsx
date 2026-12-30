import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

export function AnalyticsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);

  const { data, isLoading } = useQuery({
    queryKey: ['analytics-summary', from, to],
    queryFn: () =>
      apiFetch<{
        events: { eventType: string; count: number }[];
        devices: { deviceType: string; count: number }[];
        browsers: { browser: string; count: number }[];
      }>(`/api/analytics/summary?${query.toString()}`),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Analytics</h1>
          <p className="text-sm text-slate-500">QR scans, AR recognition, video plays, and device breakdown.</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="text-sm text-slate-500">Loading analytics...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">AR Events</h2>
            <div className="space-y-2 text-sm">
              {(data?.events || []).length === 0 ? (
                <div className="text-xs text-slate-400">No events recorded yet.</div>
              ) : (
                data?.events.map((e) => (
                  <div key={e.eventType} className="flex justify-between">
                    <span className="text-slate-600">{e.eventType}</span>
                    <span className="font-semibold text-slate-900">{e.count}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Devices</h2>
            <div className="space-y-2 text-sm">
              {(data?.devices || []).length === 0 ? (
                <div className="text-xs text-slate-400">No device data yet.</div>
              ) : (
                data?.devices.map((d) => (
                  <div key={d.deviceType} className="flex justify-between">
                    <span className="text-slate-600">{d.deviceType}</span>
                    <span className="font-semibold text-slate-900">{d.count}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Browsers</h2>
            <div className="space-y-2 text-sm">
              {(data?.browsers || []).length === 0 ? (
                <div className="text-xs text-slate-400">No browser data yet.</div>
              ) : (
                data?.browsers.map((b) => (
                  <div key={b.browser} className="flex justify-between">
                    <span className="text-slate-600">{b.browser}</span>
                    <span className="font-semibold text-slate-900">{b.count}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
