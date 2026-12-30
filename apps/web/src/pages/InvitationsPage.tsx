import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Copy, Trash2, ExternalLink } from 'lucide-react';
import { apiFetch } from '../lib/api';

export function InvitationsPage() {
  const qc = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [form, setForm] = useState({
    title: '',
    customerName: '',
    category: 'WEDDING',
    physicalWidthIn: 5,
    physicalHeightIn: 7,
    eventVenue: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['invitations'],
    queryFn: () => apiFetch<{ invitations: any[] }>('/api/invitations'),
  });

  const createMutation = useMutation({
    mutationFn: (payload: typeof form) =>
      apiFetch('/api/invitations', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invitations'] });
      setShowModal(false);
      setForm({
        title: '',
        customerName: '',
        category: 'WEDDING',
        physicalWidthIn: 5,
        physicalHeightIn: 7,
        eventVenue: '',
      });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/invitations/${id}/duplicate`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invitations'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/invitations/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invitations'] }),
  });

  const invitations = (data?.invitations || []).filter((inv) =>
    filter === 'ALL' ? true : inv.status === filter
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Invitations</h1>
          <p className="text-sm text-slate-500">Manage physical card templates, AR targets, and QR codes.</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-3.5 py-2 rounded-md"
        >
          <Plus className="w-4 h-4" /> New Invitation
        </button>
      </div>

      <div className="flex gap-2">
        {['ALL', 'DRAFT', 'READY', 'PUBLISHED', 'FAILED'].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1 rounded text-xs font-medium border ${
              filter === s
                ? 'bg-blue-50 border-blue-300 text-blue-700'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Size (in)</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            ) : invitations.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No invitations found.
                </td>
              </tr>
            ) : (
              invitations.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <Link to={`/admin/invitations/${inv.id}`} className="hover:text-blue-600">
                      {inv.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{inv.customerName}</td>
                  <td className="px-4 py-3 text-slate-600 text-xs">{inv.category}</td>
                  <td className="px-4 py-3 text-slate-600 text-xs">
                    {inv.physicalWidthIn} × {inv.physicalHeightIn}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${
                        inv.status === 'PUBLISHED'
                          ? 'bg-green-100 text-green-700'
                          : inv.status === 'FAILED'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {inv.status === 'PUBLISHED' && (
                      <a
                        href={`/ar/${inv.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center text-blue-600 hover:underline text-xs"
                      >
                        <ExternalLink className="w-3.5 h-3.5 mr-1" /> AR
                      </a>
                    )}
                    <button
                      onClick={() => duplicateMutation.mutate(inv.id)}
                      className="text-slate-500 hover:text-slate-800"
                      title="Duplicate"
                    >
                      <Copy className="w-4 h-4 inline" />
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(inv.id)}
                      className="text-slate-500 hover:text-red-600"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4 inline" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate(form);
            }}
            className="bg-white rounded-lg max-w-md w-full p-6 space-y-4 shadow-lg"
          >
            <h2 className="text-lg font-semibold text-slate-900">Create Invitation</h2>
            <div className="space-y-3 text-sm">
              <input
                required
                placeholder="Invitation Title (e.g. Aarav & Meera Wedding)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full border border-slate-300 rounded px-3 py-2"
              />
              <input
                required
                placeholder="Customer Name"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="w-full border border-slate-300 rounded px-3 py-2"
              />
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full border border-slate-300 rounded px-3 py-2"
              >
                <option value="WEDDING">Wedding</option>
                <option value="ENGAGEMENT">Engagement</option>
                <option value="BIRTHDAY">Birthday</option>
                <option value="RECEPTION">Reception</option>
                <option value="BABY_SHOWER">Baby Shower</option>
                <option value="CORPORATE">Corporate</option>
                <option value="CUSTOM">Custom</option>
              </select>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-slate-600">
                  Width (inches)
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={form.physicalWidthIn}
                    onChange={(e) => setForm({ ...form, physicalWidthIn: Number(e.target.value) })}
                    className="mt-1 w-full border border-slate-300 rounded px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs text-slate-600">
                  Height (inches)
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={form.physicalHeightIn}
                    onChange={(e) => setForm({ ...form, physicalHeightIn: Number(e.target.value) })}
                    className="mt-1 w-full border border-slate-300 rounded px-3 py-2 text-sm"
                  />
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                {createMutation.isPending ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
