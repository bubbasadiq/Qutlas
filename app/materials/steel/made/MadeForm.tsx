'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import RequestForm from '../../../request/RequestForm';
import { Choices, Field, FilePicker, useFiles } from '../../../request/parts';

const finishes = ['Bare steel', 'Primed', 'Painted', 'Not sure'] as const;
const route = { name: 'Steel fabrication', prefix: 'QF', button: 'Get my price', done: 'Drawing received. The price comes next.', next: 'We check it can be made, then reply within one working day with a price and a date.' };

export default function MadeForm() {
  const picker = useFiles();
  const [text, setText] = useState(useSearchParams().get('brief') ?? '');
  const [quantity, setQuantity] = useState('1');
  const [finish, setFinish] = useState<(typeof finishes)[number]>('Not sure');
  const problem = !picker.files.length && !text.trim() ? 'Add a drawing, or describe what you want made.' : !(Number(quantity) >= 1) ? 'Add how many you need.' : '';

  return (
    <RequestForm route={route} problem={problem} files={picker.files} fields={{ Description: text, Quantity: quantity, Finish: finish }}
      aside={<div className="ask-switch"><div className="slab slab-steel" aria-hidden="true" /><p>Only need plain pieces?</p><Link className="secondary-button" href="/materials/steel">Price them now</Link></div>}>
      <FilePicker label="Add your drawing, sketch or photo" picker={picker} />
      <Field label="What is it, and how big?"><textarea rows={5} value={text} onChange={(event) => setText(event.target.value)} /></Field>
      <div className="ask-row"><Field label="How many"><input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></Field></div>
      <Choices label="Finish" options={finishes} value={finish} onChange={setFinish} />
    </RequestForm>
  );
}
