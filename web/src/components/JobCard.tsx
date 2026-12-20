import { memo } from 'react';
import { Button, Tag, Tile } from '@carbon/react';
import { AiAgent, Launch } from '@carbon/icons-react';
import { type Job, ROLE_TAG, backers, cityLabel, expText, placeTags, places, postedText, salary, stage } from '../lib/jobs';

export type CardActions = {
  isNew: (j: Job) => boolean;
  onOpen: (j: Job) => void;
  onAzyaz: (j: Job) => void;
  onDraft?: (j: Job) => void;   // only when the private repository is connected
  status?: string;              // "In Applications: …"
  drafting?: boolean;
};

export function JobTags({ job, isNew }: { job: Job; isNew: boolean }) {
  return (
    <div className="tags">
      <Tag size="sm" type={ROLE_TAG[job.role] || 'gray'}>{job.role}</Tag>
      {isNew && <Tag size="sm" type="green">New</Tag>}
      {job.remote === true && <Tag size="sm" type="cool-gray">Remote</Tag>}
      {job.remote === 'hybrid' && <Tag size="sm" type="cool-gray">Hybrid</Tag>}
      {backers(job).map((b) => <Tag key={b} size="sm" type="gray">{b === 'Y Combinator' && job.yc_batch ? `YC ${job.yc_batch}` : b}</Tag>)}
    </div>
  );
}

export function ExpValue({ job }: { job: Job }) {
  const e = expText(job.exp);
  if (!e) return <span className="muted">Not stated</span>;
  return <>{e.text}{e.estimated && <> <span className="est">(est. from title)</span></>}</>;
}

function JobCard({ job, isNew, onOpen, onAzyaz, onDraft, status, drafting }: { job: Job } & CardActions) {
  const p = places(job);
  const cities = [...placeTags(job).cities].map(cityLabel);
  const shown = cities.length ? cities : p;
  const link = job.apply_url || job.job_page || '';
  return (
    <Tile className="post">
      <button className="title" onClick={() => onOpen(job)}>{job.title}</button>
      <p className="company"><b>{job.company}</b>{stage(job.company_stage) && ` · ${stage(job.company_stage)}`}</p>
      <JobTags job={job} isNew={isNew(job)} />
      <dl className="facts">
        <div className="xp"><dt>Experience</dt><dd><ExpValue job={job} /></dd></div>
        <div><dt>Location</dt><dd>{!shown.length ? (job.remote === true ? 'Remote' : <span className="muted">Not listed</span>)
          : <>{shown[0]}{shown.length > 1 && <> <span className="muted" title={shown.join(' · ')}>+{shown.length - 1} more</span></>}</>}</dd></div>
        <div><dt>Salary</dt><dd>{job.salary ? salary(job.salary) : <span className="muted">Not listed</span>}</dd></div>
        <div><dt>Posted</dt><dd>{postedText(job)}</dd></div>
      </dl>
      {job.summary && <p className="summary">{job.summary}</p>}
      <div className="post-foot">
        <button className="more" onClick={() => onOpen(job)}>{job.jd ? 'Read full job description' : 'View job details'} →</button>
        <div className="post-actions">
          {status ? <Tag size="md" type="blue">In Applications: {status}</Tag>
            : onDraft && <Button size="md" kind="ghost" disabled={drafting} onClick={() => onDraft(job)}>{drafting ? 'Drafting…' : 'Draft answers'}</Button>}
          <Button size="md" kind="ghost" renderIcon={AiAgent} onClick={() => onAzyaz(job)}>Send to Azyaz</Button>
          {link && <Button size="md" kind="tertiary" href={link} target="_blank" rel="noopener noreferrer" renderIcon={Launch}>Apply</Button>}
        </div>
      </div>
    </Tile>
  );
}
export default memo(JobCard);
