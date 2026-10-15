import { useMusic } from '../context/MusicContext';

export default function MusicToggle() {
  const { enabled, toggle } = useMusic();
  return (
    <button
      onClick={toggle}
      style={{
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        color: 'inherit',
        fontSize: 14,
        marginLeft: 12,
      }}
      title={enabled ? 'Mute Music' : 'Unmute Music'}
    >
      {enabled ? '🔈 Music On' : '🔇 Music Off'}
    </button>
  );
}
