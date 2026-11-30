import { CONTROL_ROWS } from './data';
import s from './landing.module.css';

const Keys = ({ keys }: { keys: string[] | null }) =>
  keys && keys.length ? (
    <>
      {keys.map((k) => (
        <kbd key={k} className={s.kbd}>
          {k}
        </kbd>
      ))}
    </>
  ) : (
    <span className={s.none}>
      <span aria-hidden="true">—</span>
      <span className="visually-hidden">None</span>
    </span>
  );

const VIEWS = [
  {
    title: 'Outdoors',
    text: 'An isometric view of the whole valley. Turn it in quarter steps, zoom in on the falls, or pan along the river.',
  },
  {
    title: 'Inside the cabin',
    text: 'Step through the door for a cutaway of both floors. Walls between you and the room fade away as you turn.',
  },
  {
    title: 'Phones and tablets',
    text: 'Tap to walk, pinch to zoom and drag to turn. Every action has a button, so nothing needs a keyboard.',
  },
  {
    title: 'Screenshot mode',
    text: 'Press H, or tap the eye beside the gear on a phone, to hide everything but the valley.',
  },
];

export function Controls() {
  return (
    <section className={s.section} id="controls" aria-labelledby="controls-title">
      <div className={s.wrap}>
        <div className={s.sectionHead}>
          <p className={s.eyebrow}>Controls</p>
          <h2 className={s.h2} id="controls-title">
            Point, click,
            <span>and you’re home</span>
          </h2>
          <p className={s.lead}>Play with a mouse and keyboard, or with your fingers on a phone or tablet.</p>
        </div>
        <div className={`${s.panel} ${s.tableWrap}`}>
          <table className={s.table}>
            <caption className="visually-hidden">Controls for mouse and keyboard, and for touch screens</caption>
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col">Mouse and keyboard</th>
                <th scope="col">Touch</th>
              </tr>
            </thead>
            <tbody>
              {CONTROL_ROWS.map((row) => (
                <tr key={row.action}>
                  <th scope="row">{row.action}</th>
                  <td>
                    <Keys keys={row.keys} />
                  </td>
                  <td>
                    <Keys keys={row.touch} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className={s.views}>
          {VIEWS.map((v) => (
            <li key={v.title} className={`${s.panel} ${s.view}`}>
              <h4>{v.title}</h4>
              <p>{v.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
