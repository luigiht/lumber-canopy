'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { t } from '@/i18n';
import { useGame } from '@/game/store';
import { OTTER_DEFAULT_NAME, OTTER_NAME_MAX, checkOtterName, type NameProblem } from '@/game/otter';
import { renameOtter, resetOtterName } from '@/game/actions';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';

const PROBLEM: Record<NameProblem, string> = {
  empty: 'Type a name.',
  long: 'Keep it to {max} characters or fewer.',
  chars: 'Use only letters, numbers, spaces, apostrophes and hyphens.',
  letter: 'Include at least one letter.',
};

/**
 * Naming the otter. Opened by the best-friend celebration (which asks first: Rename or Maybe later)
 * or from the otter's panel at any time after that.
 */
export function OtterNamePanel() {
  const otter = useGame((s) => s.otter);
  const offer = useGame((s) => s.renameOffer);
  const [asking, setAsking] = useState(offer);
  const [value, setValue] = useState(otter.name);
  const [touched, setTouched] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { problem } = checkOtterName(value);
  // Show problems once the player has typed, so the field doesn't open in red.
  const shown = touched ? problem : null;

  useEffect(() => {
    if (!asking) input.current?.select();
  }, [asking]);

  const back = useGame((s) => s.nameReturn);
  const close = () => useGame.setState({ panel: offer ? null : back, renameOffer: false });
  const later = () => useGame.setState({ panel: null, renameOffer: false });

  if (asking)
    return (
      <Dialog title={t('Best friends!')} onClose={later}>
        <p className={ui.p}>
          <span className={ui.icon} aria-hidden="true">
            <ItemIcon icon="heart" />
          </span>{' '}
          {t('You and {name} are best friends! Would you like to give them a new name?', { name: otter.name })}
        </p>
        <p className={ui.note}>{t('You can rename them any time from their panel.')}</p>
        <div className={ui.row}>
          <button className={`${ui.text} ${ui.primary}`} onClick={() => setAsking(false)}>
            {t('Rename')}
          </button>
          <button className={ui.text} onClick={later}>
            {t('Maybe later')}
          </button>
        </div>
      </Dialog>
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!problem) renameOtter(value);
  };

  return (
    <Dialog title={t('Rename {name}', { name: otter.name })} onClose={close}>
      <form onSubmit={submit} noValidate>
        <label className={ui.field}>
          {t('New name')}
          <input
            ref={input}
            className={ui.input}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setTouched(true);
            }}
            maxLength={OTTER_NAME_MAX + 8}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!shown}
            aria-describedby="otter-name-help"
          />
        </label>
        <p id="otter-name-help" className={shown ? ui.error : ui.note} role={shown ? 'alert' : undefined}>
          {shown
            ? t(PROBLEM[shown], { max: OTTER_NAME_MAX })
            : t('Up to {max} characters: letters, numbers, spaces, apostrophes and hyphens.', { max: OTTER_NAME_MAX })}
        </p>
        <div className={ui.row}>
          <button type="submit" className={`${ui.text} ${ui.primary}`} disabled={!!problem}>
            {t('Save name')}
          </button>
          {otter.name !== OTTER_DEFAULT_NAME && (
            <button type="button" className={ui.text} onClick={() => resetOtterName()}>
              {t('Reset to {name}', { name: OTTER_DEFAULT_NAME })}
            </button>
          )}
          <button type="button" className={ui.text} onClick={close}>
            {t('Cancel')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
