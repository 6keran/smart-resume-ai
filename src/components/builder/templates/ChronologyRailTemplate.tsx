import type { ResumeData } from '@/types/resume';
import { chronologySections, type ResumeSection } from './chronologySections';
import { DocumentSection, ResumeIdentity } from './DocumentSections';
import { isSectionVisible } from './templateUtils';

// Start another row when an explicit reorder crosses back from the rail into work.
// Each group's source order then remains the candidate's chosen reading order.
function layoutRows(sections: ResumeSection[]) {
  const rows: { wide?: ResumeSection; work: ResumeSection[]; rail: ResumeSection[] }[] = [];
  for (const section of sections) {
    if (section.placement === 'wide') {
      rows.push({ wide: section, work: [], rail: [] });
      continue;
    }
    let row = rows.at(-1);
    if (!row || row.wide || (section.placement === 'work' && row.rail.length)) {
      row = { work: [], rail: [] };
      rows.push(row);
    }
    row[section.placement].push(section);
  }
  return rows;
}

export default function ChronologyRailTemplate({ data }: { data: ResumeData }) {
  return (
    <div className="chronology-rail" role="document" aria-label="Résumé">
      {isSectionVisible('personal', data.hiddenSections) && <ResumeIdentity info={data.personalInfo} />}
      {layoutRows(chronologySections(data)).map(row => row.wide
        ? <DocumentSection key={row.wide.id} section={row.wide} />
        : <div key={(row.work[0] ?? row.rail[0]).id} className="chronology-rail-columns">
            {[row.work, row.rail].map((sections, column) => sections.length > 0 && (
              <div key={column}>
                {sections.map(section => <DocumentSection key={section.id} section={section} />)}
              </div>
            ))}
          </div>
      )}
    </div>
  );
}
