'use client';
import { use } from 'react';
import PortalShell from '@/components/PortalShell';

export default function ReceiptDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolved = use(params);
  return <PortalShell initialView="receipt" initialReceiptId={decodeURIComponent(resolved.id)} />;
}
