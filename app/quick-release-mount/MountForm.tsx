'use client';

import { useState } from 'react';
import RequestForm from '../request/RequestForm';
import { Field, FilePicker, useFiles } from '../request/parts';

const route = { name: 'Quick-release mount', prefix: 'QR', button: 'Ask for a pair', done: 'We have your request.', next: 'We reply within one working day. Pairs go out once they pass our load tests.' };

export default function MountForm() {
  const picker = useFiles();
  const [pairs, setPairs] = useState('1');
  const [carries, setCarries] = useState('');
  return (
    <RequestForm route={route} problem={!(Number(pairs) > 0) ? 'Tell us how many pairs.' : !carries.trim() ? 'Tell us what it will carry.' : ''} files={picker.files} fields={{ Pairs: pairs, 'What it will carry': carries }}>
      <Field label="How many pairs?"><input inputMode="numeric" value={pairs} onChange={(event) => setPairs(event.target.value)} /></Field>
      <Field label="What will it carry, and how heavy is it?"><input value={carries} onChange={(event) => setCarries(event.target.value)} /></Field>
      <FilePicker label="Add a drawing if you have one" picker={picker} />
    </RequestForm>
  );
}
