'use client';

import { useRouter } from 'next/navigation';
import { ChangeEvent, useRef, useState } from 'react';
import { acceptAttribute, opensInDraw } from './lib/files';
import { setPendingFiles } from './lib/pending-files';
import { routeBrief } from './lib/route-brief';
import { PaperIcon } from './request/parts';

const service = /\b(?:repair\w*|fix(?:ing)?|broken|servic(?:e|ing)|maintain|maintenance|install\w*|replace\w*|refurbish\w*|re-?paint\w*|re-?spray\w*|deliver(?:y|ed)?|quotation|invoice|call me|visit|site visit)\b/i;

// The homepage box. The words decide which page opens next (see lib/route-brief), and any files go along.
export default function HomeRequirement() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const go = () => {
    const brief = text.trim();
    setPendingFiles(files, brief);
    // Anything to be made starts as a drawing, and a file we can open starts as that one. Work on something they have is for the team.
    const draws = !service.test(brief);
    if (draws && files.some((file) => opensInDraw(file.name))) { router.push('/draw'); return; }
    const page = draws && !files.length && brief ? '/draw' : routeBrief(brief);
    router.push(`${page}${brief ? `?brief=${encodeURIComponent(brief)}` : ''}`);
  };

  return (
    <form className="home-ask" onSubmit={(event) => { event.preventDefault(); go(); }}>
      <label htmlFor="requirement" className="sr-only">Describe what you need</label>
      <textarea id="requirement" rows={2} value={text} onChange={(event) => setText(event.target.value)} placeholder="Table to hold 200kg" />
      <div className="home-ask-actions">
        <input ref={input} type="file" multiple hidden accept={acceptAttribute} onChange={(event: ChangeEvent<HTMLInputElement>) => { setFiles([...files, ...Array.from(event.currentTarget.files ?? [])]); event.currentTarget.value = ''; }} />
        <button type="button" className="home-ask-attach" onClick={() => input.current?.click()}><PaperIcon />{files.length ? `${files.length} ${files.length === 1 ? 'file' : 'files'} added` : 'Drawing or photo'}</button>
        <button type="submit" className="primary-button">Make it</button>
      </div>
    </form>
  );
}
