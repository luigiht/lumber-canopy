import styles from './LoadingStatus.module.css';

/**
 * The loading screens' status: the pixel spinner with a caption under it. A fragment, so the
 * screen's own column lays the two out. Only opacity animates, so the spinner keeps going while
 * the main thread is busy.
 */
export function LoadingStatus({ text }: { text: string }) {
  return (
    <>
      <span className={styles.spinner} aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} />
        ))}
      </span>
      <span className={styles.text}>{text}</span>
    </>
  );
}
