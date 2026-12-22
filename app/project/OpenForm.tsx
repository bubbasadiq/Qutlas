'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { briefRoutes } from '../lib/route-brief';
import RequestForm from '../request/RequestForm';
import { Choices, Field, FilePicker, useFiles } from '../request/parts';

const places = ['Indoors', 'Outdoors', 'Both'] as const;
const priorities = ['Strength', 'Looks', 'Low cost', 'Low weight'] as const;
const route = { name: 'Choose a material', prefix: 'QM', button: 'Suggest a material', done: 'Job understood. We are choosing the material.', next: 'We reply within one working day with the material we would use, why, and a price.' };

export default function OpenForm() {
  const router = useRouter();
  const params = useSearchParams();
  const material = params.get('material') ?? '';
  const elsewhere = material in briefRoutes && material !== 'open' ? briefRoutes[material as keyof typeof briefRoutes] : '';
  const picker = useFiles();
  const [text, setText] = useState(params.get('brief') ?? '');
  const [place, setPlace] = useState<(typeof places)[number] | ''>('');
  const [priority, setPriority] = useState<(typeof priorities)[number] | ''>('');
  const [dimensions, setDimensions] = useState('');

  // Older links named a material on this page. Send them to that material's own page.
  useEffect(() => { if (elsewhere) router.replace(elsewhere); }, [elsewhere, router]);
  if (elsewhere) return null;

  return (
    <RequestForm route={route} problem={!text.trim() && !picker.files.length ? 'Tell us what you want to build, or add a photo.' : ''} files={picker.files}
      fields={{ 'What they want to build': text, 'Where it will be used': place, 'Matters most': priority, 'Rough size': dimensions }}>
      <Field label="What do you want to build?"><textarea rows={5} value={text} onChange={(event) => setText(event.target.value)} /></Field>
      <Choices label="Where will it be used?" options={places} value={place} onChange={setPlace} />
      <Choices label="What matters most?" options={priorities} value={priority} onChange={setPriority} />
      <Field label="Rough size" optional><input value={dimensions} onChange={(event) => setDimensions(event.target.value)} /></Field>
      <FilePicker label="Add a sketch or photo" picker={picker} />
    </RequestForm>
  );
}
