import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

interface DashboardStats {
  totalInvitations: number;
  activeInvitations: number;
  publishedInvitations: number;
  totalQrScans: number;
  totalVideoPlays: number;
  pendingJobs: number;
  failedCompilations: number;
}

export function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => apiFetch<DashboardStats>('/api/invitations/dashboard/stats'),
  });

  const cards = [
    { label: 'Total Invitations', value: data?.totalInvitations ?? 0 },
    { label: 'Active Invitations', value: data?.activeInvitations ?? 0 },
    { label: 'Published Invitations', value: data?.publishedInvitations ?? 0 },
    { label: 'Total QR Scans', value: data?.totalQrScans ?? 0 },
    { label: 'Total Video Plays', value: data?.totalVideoPlays ?? 0 },
    { label: 'Pending Jobs', value: data?.pendingJobs ?? 0 },
    { label: 'Failed AR Compilations', value: data?.failedCompilations ?? 0, alert: (data?.failedCompilations ?? 0) > 0 },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">Overview of your WebAR invitation campaigns and processing queue.</p>
      </div>

      {isLoading ? (
        <div className="text-sm text-slate-500">Loading metrics...</div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {cards.map((c) => (
            <div
              key={c.label}
              className={`bg-white border rounded-lg p-4 ${
                c.alert ? 'border-red-300 bg-red-50/40' : 'border-slate-200'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">{c.label}</div>
              <div className={`mt-1 text-2xl font-semibold ${c.alert ? 'text-red-600' : 'text-slate-900'}`}>
                {c.value}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
