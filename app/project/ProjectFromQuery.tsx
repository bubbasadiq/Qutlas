'use client';

import { useSearchParams } from 'next/navigation';
import ProjectConfigurator from '../ProjectConfigurator';

export default function ProjectFromQuery() {
  const params = useSearchParams();
  return <ProjectConfigurator initialMaterial={params.get('material') ?? 'unsure'} initialStartMode={params.get('startMode') ?? 'description'} initialItemName={params.get('item') ?? ''} initialDescription={params.get('brief') ?? ''} startAtDetails={params.has('brief') || params.get('startMode') === 'drawing' || params.get('startMode') === 'idea'} />;
}
