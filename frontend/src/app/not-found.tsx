/**
 * Opis: Strona 404 w języku polskim, z brandingiem i drogą powrotną.
 * Bez niej Next.js pokazuje domyślny ekran po angielsku.
 */
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="auth-bg">
      <div style={{ textAlign: 'center', padding: 24, maxWidth: 460 }}>
        <div style={{ fontSize: 64, fontWeight: 700, color: '#0a84ff', lineHeight: 1 }}>404</div>
        <h1 style={{ fontSize: 22, margin: '16px 0 8px' }}>Nie znaleziono strony</h1>
        <p style={{ color: '#98989d', marginBottom: 24 }}>
          Strona, której szukasz, nie istnieje lub została przeniesiona.
          Sprawdź adres albo wróć do listy aukcji.
        </p>
        <Link
          href="/"
          style={{
            display: 'inline-block',
            padding: '10px 20px',
            background: '#0a84ff',
            color: '#fff',
            borderRadius: 8,
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          Wróć do portalu
        </Link>
      </div>
    </div>
  );
}
