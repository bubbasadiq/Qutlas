import { BAR, SHEET, barPlans, sheetPlans } from '../lib/draw/nest';
import type { Piece } from '../lib/draw/models';

// How the pieces come out of full bars and sheets.
export default function Plan({ pieces }: { pieces: Piece[] }) {
  return (
    <div className="draw-plan">
      {barPlans(pieces).map(({ name, bars }) => (
        <section key={name}>
          <h3>{name}, {bars.length} {bars.length === 1 ? 'bar' : 'bars'}</h3>
          {bars.slice(0, 12).map((bar, index) => <div className="draw-bar" key={index}>{bar.cuts.map((cut, i) => <span key={i} style={{ width: `${(cut / BAR) * 100}%` }}>{cut >= 500 ? cut : ''}</span>)}</div>)}
          {bars.length > 12 && <p>And {bars.length - 12} more. All of them are in the PDF.</p>}
        </section>
      ))}
      {sheetPlans(pieces).map(({ name, sheets }) => (
        <section key={name}>
          <h3>{name}, {sheets.length} {sheets.length === 1 ? 'sheet' : 'sheets'}</h3>
          <div className="draw-sheets">{sheets.slice(0, 6).map((parts, index) => (
            <svg key={index} viewBox={`-6 -6 ${SHEET.w + 12} ${SHEET.h + 12}`} aria-hidden="true"><rect width={SHEET.w} height={SHEET.h} className="is-sheet" />{parts.map((part, i) => <rect key={i} x={part.x} y={part.y} width={part.w} height={part.h} />)}</svg>
          ))}</div>
        </section>
      ))}
    </div>
  );
}
