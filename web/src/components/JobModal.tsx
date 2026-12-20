import { useEffect, useState } from 'react';
import { Button, ComposedModal, InlineLoading, InlineNotification, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { AiAgent, Launch } from '@carbon/icons-react';
import { type Job, places, postedText, safeHtml, salary, stage } from '../lib/jobs';
import { ExpValue, JobTags } from './JobCard';

type Props = { job: Job | null; isNew: (j: Job) => boolean; onClose: () => void; onAzyaz: (j: Job) => void };

// Full job description, loaded from data/jd/<hash>.json and cleaned to simple formatting.
export default function JobModal({ job, isNew, onClose, onAzyaz }: Props) {
  const [jd, setJd] = useState<{ id: string; html: string | null } | null>(null);
  useEffect(() => {
    if (!job?.jd) return;
    let live = true;
    fetch(`../data/jd/${encodeURIComponent(job.jd)}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(({ html }) => { if (live) setJd({ id: job.id, html: safeHtml(html || '') || null }); })
      .catch(() => { if (live) setJd({ id: job.id, html: null }); });
    return () => { live = false; };
  }, [job]);
  useEffect(() => {
    if (!job) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as Element)?.closest?.('[aria-expanded="true"]')) onClose(); };
    // Capture phase: the close button's tooltip swallows Escape when it has focus.
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, [job, onClose]);
  if (!job) return null;
  const p = places(job);
  const quote = job.exp && !job.exp.estimated && !job.experience && job.exp.text && !/^\d+\+? years?$/i.test(job.exp.text) ? job.exp.text : '';
  const link = job.apply_url || job.job_page || '';
  const loading = !!job.jd && jd?.id !== job.id;
  const html = jd?.id === job.id ? jd.html : null;
  return (
    <ComposedModal open size="md" onClose={() => { onClose(); return true; }} aria-label={job.title}>
      <ModalHeader label={job.company + (stage(job.company_stage) ? ` · ${stage(job.company_stage)}` : '')} title={job.title} />
      <ModalBody hasScrollingContent aria-label="Job description">
        <JobTags job={job} isNew={isNew(job)} />
        <dl className="facts-m">
          <div><dt>Experience</dt><dd><ExpValue job={job} /></dd></div>
          <div><dt>Location</dt><dd>{p.length ? p.join(' · ') : <span className="muted">Not listed</span>}</dd></div>
          <div><dt>Salary</dt><dd>{job.salary ? salary(job.salary) : <span className="muted">Not listed</span>}</dd></div>
          <div><dt>Posted</dt><dd>{postedText(job)}</dd></div>
          {job.visa && <div><dt>Visa</dt><dd>{job.visa}</dd></div>}
          {quote && <div className="quote"><dt>From the posting</dt><dd>“{quote}”</dd></div>}
        </dl>
        {loading ? <InlineLoading status="active" description="Loading the job description…" />
          : html ? <div className="jd" dangerouslySetInnerHTML={{ __html: html }} />
          : <InlineNotification className="jd-notice" kind="info" lowContrast hideCloseButton title="Full description not available"
              subtitle="This company's job page couldn't be read automatically. Use Apply to see the full posting." />}
      </ModalBody>
      <ModalFooter>
        <Button kind="ghost" onClick={onClose}>Close</Button>
        <Button kind="secondary" renderIcon={AiAgent} onClick={() => onAzyaz(job)}>Send to Azyaz</Button>
        {link && <Button kind="primary" href={link} target="_blank" rel="noopener noreferrer" renderIcon={Launch}>Apply</Button>}
      </ModalFooter>
    </ComposedModal>
  );
}
