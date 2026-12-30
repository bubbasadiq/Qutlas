'use client';

import { useState } from 'react';
import RequestForm from '../request/RequestForm';
import { Choices, Field, FilePicker, useFiles } from '../request/parts';

const shapes = ['Two slopes', 'Four slopes', 'Hidden behind a wall', 'Not sure'] as const;
const sheets = ['Long span aluminium', 'Step tile', 'Stone coated', 'Other'] as const;
const route = { name: 'Solar rack', prefix: 'QS', button: 'Send for price', done: 'We have your roof.', next: 'We reply within one working day to arrange a look at the roof and walls. The price follows that.' };

export default function RackForm() {
  const picker = useFiles();
  const [panels, setPanels] = useState('4');
  const [shape, setShape] = useState<(typeof shapes)[number] | ''>('');
  const [sheet, setSheet] = useState<(typeof sheets)[number] | ''>('');
  return (
    <RequestForm route={route} place="Where is the house?" problem={!(Number(panels) > 0) ? 'Tell us how many panels.' : !shape ? 'Choose the shape of your roof.' : ''} files={picker.files} fields={{ Panels: panels, 'Roof shape': shape, 'Roofing sheet': sheet }}>
      <Field label="How many panels?"><input inputMode="numeric" value={panels} onChange={(event) => setPanels(event.target.value)} /></Field>
      <Choices label="What shape is the roof?" options={shapes} value={shape} onChange={setShape} />
      <Choices label="What sheet is on it?" options={sheets} value={sheet} onChange={setSheet} />
      <FilePicker label="Add photos of the roof and the eaves" picker={picker} />
    </RequestForm>
  );
}
