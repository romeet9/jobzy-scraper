import { useMemo } from 'react';
import { Button, Checkbox, DismissibleTag, Dropdown, FilterableMultiSelect, RadioButton, RadioButtonGroup, Tag, Toggle } from '@carbon/react';
import { EXP_OPTIONS, type Filters, ROLES, ROLE_LABEL, type Scan, investorCounts, isGradPost, locationOptions, placeName } from '../lib/jobs';

type Props = {
  open: boolean; scan: Scan | null; f: Filters; shown: number; activeCount: number;
  set: (patch: Partial<Filters>) => void; onClear: () => void; onClose: () => void;
};
type Opt = { id: string; label: string };

// Filters panel above the dock (a bottom sheet on phones): Role, Location, Experience, Backed by.
export default function FiltersPanel({ open, scan, f, shown, activeCount, set, onClear, onClose }: Props) {
  const locOpts = useMemo<Opt[]>(() => (scan ? locationOptions(scan) : []), [scan]);
  const inv = useMemo(() => (scan ? investorCounts(scan) : []), [scan]);
  const pool = useMemo(() => (scan?.jobs || []).filter((j) => !(f.hideGrad && isGradPost(j))), [scan, f.hideGrad]);
  const gradN = useMemo(() => (scan?.jobs || []).filter(isGradPost).length, [scan]);
  const selectedLocs = locOpts.filter((o) => f.locs.has(o.id));
  const expItems = EXP_OPTIONS.map(([id, label]) => ({ id, label }));
  const badge = (n: number) => (n ? <Tag size="sm" type="high-contrast">{n}</Tag> : null);
  const toggleInv = (name: string, on: boolean) => { const next = new Set(f.investors); if (on) next.add(name); else next.delete(name); set({ investors: next }); };

  return (
    <>
      <aside className={`side${open ? ' open' : ''}`} id="side" aria-label="Filters" role={open ? 'dialog' : undefined} aria-modal={open || undefined} inert={!open}>
        <div className="side-head">
          <h2>Filters</h2>
          <div className="acts">
            {activeCount > 0 && <Button kind="ghost" size="sm" onClick={onClear}>Clear all</Button>}
            <Button kind="ghost" size="md" onClick={onClose}>Close</Button>
          </div>
        </div>
        <div className="side-body">
          <div className="fsecs">
            <section className="fsec" aria-labelledby="h-role">
              <h3 className="sec-title" id="h-role">Role{badge(f.role ? 1 : 0)}</h3>
              <RadioButtonGroup legendText={<span className="cds--visually-hidden">Role</span>} name="role" orientation="vertical" valueSelected={f.role}
                onChange={(v) => set({ role: String(v ?? '') })}>
                {ROLES.map((r) => (
                  <RadioButton key={r || 'all'} id={`role-${r || 'all'}`} value={r}
                    labelText={`${ROLE_LABEL[r]} (${r ? pool.filter((j) => j.role === r).length : pool.length})`} />
                ))}
              </RadioButtonGroup>
            </section>
            <section className="fsec" aria-labelledby="h-loc">
              <h3 className="sec-title" id="h-loc">Location{badge(f.locs.size + (f.remote ? 1 : 0))}</h3>
              <div className="field">
                <FilterableMultiSelect<Opt> id="loc" titleText="Cities or countries" placeholder="Type or choose" items={locOpts}
                  itemToString={(o) => o?.label || ''} selectedItems={selectedLocs} selectionFeedback="top-after-reopen"
                  onChange={({ selectedItems }) => set({ locs: new Set((selectedItems || []).map((o) => o.id)) })} />
                {f.locs.size > 0 && (
                  <div className="tags loc-tags" aria-label="Selected locations">
                    {[...f.locs].map((v) => (
                      <DismissibleTag key={v} size="md" type="high-contrast" text={placeName(v) || v} dismissTooltipLabel="Remove location"
                        onClose={() => { const next = new Set(f.locs); next.delete(v); set({ locs: next }); }} />
                    ))}
                  </div>
                )}
              </div>
              <div className="field">
                <Toggle id="remote" size="sm" labelText="Remote roles only" labelA="Off" labelB="On" toggled={f.remote} onToggle={(v) => set({ remote: v })} />
              </div>
            </section>
            <section className="fsec" aria-labelledby="h-exp">
              <h3 className="sec-title" id="h-exp">Experience{badge(f.myExp !== '' ? 1 : 0)}</h3>
              <div className="field">
                <Dropdown<Opt> id="exp" titleText="Years you have" label="Show every role" items={expItems} itemToString={(o) => o?.label || ''}
                  selectedItem={expItems.find((o) => o.id === f.myExp)} onChange={({ selectedItem }) => set({ myExp: selectedItem?.id ?? '' })} />
              </div>
              <Checkbox id="expUnknown" labelText="Include roles that don't say" checked={f.expUnknown} onChange={(_, { checked }) => set({ expUnknown: checked })} />
              <p className="hint">Hides roles asking for more years than you have.</p>
              <div className="field">
                <Toggle id="hideGrad" size="sm" labelText={`Hide intern & new grad roles (${gradN}${f.hideGrad ? ' hidden' : ''})`} labelA="Shown" labelB="Hidden"
                  toggled={f.hideGrad} onToggle={(v) => set({ hideGrad: v })} />
              </div>
            </section>
            <section className="fsec" aria-labelledby="h-inv">
              <h3 className="sec-title" id="h-inv">Backed by{badge(f.investors.size)}</h3>
              {inv.map(([name, n]) => (
                <Checkbox key={name} id={`inv-${name}`} labelText={`${name} (${n})`} checked={f.investors.has(name)} onChange={(_, { checked }) => toggleInv(name, checked)} />
              ))}
            </section>
          </div>
          <p className="hint" style={{ padding: '16px 16px 0' }}>Location, experience and posted date are remembered on this device.</p>
        </div>
        <div className="side-foot">
          <Button kind="primary" size="lg" onClick={onClose}>Show {shown.toLocaleString()} role{shown === 1 ? '' : 's'}</Button>
        </div>
      </aside>
      <div className={`scrim${open ? ' open' : ''}`} onClick={onClose} />
    </>
  );
}
