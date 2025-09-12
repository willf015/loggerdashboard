import { useState } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { authenticatedPost } from '@/lib/api';

export default function AccountRequestForm() {
  const [form, setForm] = useState({ fullName: '', email: '', reason: '' });
  const [status, setStatus] = useState<{ type: 'idle'|'sending'|'success'|'error'; message?: string }>({ type: 'idle' });

  const submit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setStatus({ type: 'sending' });
    try {
      const res = await fetch('/api/account-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: form.fullName, email: form.email || undefined, reason: form.reason || undefined })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Request failed');
      }
      setStatus({ type: 'success', message: 'Request submitted' });
      setForm({ fullName: '', email: '', reason: '' });
    } catch (err) {
      setStatus({ type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <div>
        <Label>Full Name</Label>
        <Input value={form.fullName} onChange={e => setForm(prev => ({ ...prev, fullName: e.target.value }))} required />
      </div>
      <div>
        <Label>Email (optional)</Label>
        <Input value={form.email} onChange={e => setForm(prev => ({ ...prev, email: e.target.value }))} />
      </div>
      <div>
        <Label>Reason (optional)</Label>
        <Input value={form.reason} onChange={e => setForm(prev => ({ ...prev, reason: e.target.value }))} />
      </div>
      <div className="flex items-center space-x-2">
        <Button type="submit">Request Account</Button>
        {status.type === 'sending' && <span className="text-sm text-gray-500">Sending...</span>}
        {status.type === 'success' && <span className="text-sm text-green-600">{status.message}</span>}
        {status.type === 'error' && <span className="text-sm text-red-600">{status.message}</span>}
      </div>
    </form>
  );
}
