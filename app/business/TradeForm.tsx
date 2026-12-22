'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import RequestForm from '../request/RequestForm';
import { Choices, Field, FilePicker, useFiles } from '../request/parts';

const often = ['Once', 'Every month', 'As the project runs'] as const;
const route = { name: 'Trade quote', prefix: 'QB', button: 'Get a trade quote', done: 'Your whole list is in.', next: 'We reply within one working day with one quote for all of it.' };

export default function TradeForm() {
  const item = useSearchParams().get('item') ?? '';
  const picker = useFiles();
  const [list, setList] = useState(item ? `10 x ${item}` : '');
  const [repeat, setRepeat] = useState<(typeof often)[number]>('Once');
  return (
    <RequestForm route={route} company place="Site address" problem={!list.trim() && !picker.files.length ? 'Add your list, as a file or typed in.' : ''} files={picker.files} fields={{ List: list, 'How often': repeat }}>
      <FilePicker label="Add your list or bill of quantities" picker={picker} />
      <Field label="Or type it here"><textarea rows={6} value={list} onChange={(event) => setList(event.target.value)} /></Field>
      <Choices label="How often do you need it?" options={often} value={repeat} onChange={setRepeat} />
    </RequestForm>
  );
}
