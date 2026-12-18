'use client';

import { useSearchParams } from 'next/navigation';
import DesignStudio from './DesignStudio';

export default function DesignFromQuery() {
  const params = useSearchParams();
  return <DesignStudio brief={params.get('brief') ?? ''} />;
}
