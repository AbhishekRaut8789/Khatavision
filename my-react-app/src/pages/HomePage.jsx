import Button from '../components/Button'

export default function HomePage() {
  return (
    <main style={{
      minHeight: '100vh',
      display: 'grid',
      placeItems: 'center',
      background: 'linear-gradient(135deg, #f5f7ff 0%, #eef2ff 100%)',
      padding: '24px',
    }}>
      <section style={{
        width: 'min(100%, 520px)',
        background: '#fff',
        border: '1px solid #e5e7eb',
        borderRadius: 24,
        boxShadow: '0 20px 45px rgba(79, 70, 229, 0.12)',
        padding: '48px 32px',
        textAlign: 'center',
      }}>
        <p style={{
          margin: '0 0 12px',
          fontSize: '0.8rem',
          fontWeight: 700,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: '#4f46e5',
        }}>
          Welcome
        </p>
        <h1 style={{ margin: 0, fontSize: 'clamp(2.2rem, 5vw, 3.3rem)', color: '#111827' }}>
          My React App
        </h1>
        <p style={{ margin: '16px 0 28px', color: '#4b5563', fontSize: '1.05rem' }}>
          Your project is organized according to the folder structure you requested.
        </p>
        <Button>Get Started</Button>
      </section>
    </main>
  )
}
