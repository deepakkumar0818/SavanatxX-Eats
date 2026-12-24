import Link from 'next/link';

export default function NotFound() {
  return (
    <main style={{ minHeight: '80vh', display: 'grid', placeContent: 'center', textAlign: 'center', gap: 12, padding: 24, fontFamily: 'var(--font-outfit), sans-serif' }}>
      <h1>Page not found</h1>
      <p>The link may be old or mistyped.</p>
      <Link href='/' style={{ color: '#861919' }}>Go to the home page</Link>
    </main>
  );
}
