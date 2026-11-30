import type { PersonalInfo } from '@/types/resume';
import type { ResumeEntry, ResumeSection } from './chronologySections';
import { formatUrl, hasContactInfo } from './templateUtils';

export function ResumeIdentity({ info }: { info?: PersonalInfo }) {
  if (!info || !Object.values(info).some(value => value?.trim())) return null;
  const roles = [...new Set([info.headline?.trim(), info.title?.trim()].filter(Boolean))];
  return (
    <header>
      {info.fullName?.trim() && <h1>{info.fullName}</h1>}
      {roles.map(role => <p key={role} className="resume-role">{role}</p>)}
      {hasContactInfo(info) && <address>
        {info.email?.trim() && <a href={'mailto:' + info.email.trim()}>{info.email}</a>}
        {info.phone?.trim() && <a href={'tel:' + info.phone.trim()}>{info.phone}</a>}
        {info.location?.trim() && <span>{info.location}</span>}
        {[info.linkedin, info.github, info.portfolio].map((url, index) => url?.trim() &&
          <a key={index} href={formatUrl(url)}>{url}</a>
        )}
      </address>}
    </header>
  );
}

function EntryRow({ entry }: { entry: ResumeEntry }) {
  const bullets = entry.bullets?.filter(value => value?.trim());
  return (
    <div className="resume-entry">
      {(entry.title?.trim() || entry.date?.trim()) && <div className="resume-entry-heading">
        {entry.title?.trim() && <h3>{entry.title}</h3>}
        {entry.date?.trim() && <span>{entry.date}</span>}
      </div>}
      {entry.lines?.map((line, index) => line?.trim() && <p key={index}>{line}</p>)}
      {entry.link?.trim() && <p><a href={formatUrl(entry.link)}>{entry.link}</a></p>}
      {Boolean(bullets?.length) && <ul>{bullets!.map((bullet, index) => <li key={index}>{bullet}</li>)}</ul>}
    </div>
  );
}

export function DocumentSection({ section }: { section: ResumeSection }) {
  return (
    <section data-section={section.id}>
      <h2>{section.title}</h2>
      {section.entries.map((entry, index) => <EntryRow key={index} entry={entry} />)}
    </section>
  );
}
