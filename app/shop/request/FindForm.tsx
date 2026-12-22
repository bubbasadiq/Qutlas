'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import RequestForm from '../../request/RequestForm';
import { Field, FilePicker, useFiles } from '../../request/parts';

const route = { name: 'Find a product', prefix: 'QP', button: 'Find it for me', done: 'We are looking for it', next: 'We reply within one working day to say whether we can get it, and for how much.' };

export default function FindForm() {
  const picker = useFiles();
  const [item, setItem] = useState(useSearchParams().get('item') ?? '');
  const [quantity, setQuantity] = useState('1');
  return (
    <RequestForm route={route} problem={!item.trim() && !picker.files.length ? 'Name the product, or add a photo of it.' : ''} files={picker.files} fields={{ Product: item, Quantity: quantity }}>
      <div className="ask-row">
        <Field label="Product, brand or item number"><input value={item} onChange={(event) => setItem(event.target.value)} /></Field>
        <Field label="How many"><input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></Field>
      </div>
      <FilePicker label="Add a photo of it" picker={picker} />
    </RequestForm>
  );
}
