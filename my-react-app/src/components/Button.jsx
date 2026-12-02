export default function Button({ children, onClick, type = 'button', variant = 'primary' }) {
  const styles = {
    primary: {
      background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
      color: '#fff',
    },
    secondary: {
      background: '#e5e7eb',
      color: '#111827',
    },
  }

  return (
    <button
      type={type}
      onClick={onClick}
      style={{
        border: 'none',
        borderRadius: 999,
        padding: '0.9rem 1.5rem',
        fontWeight: 700,
        cursor: 'pointer',
        ...styles[variant],
      }}
    >
      {children}
    </button>
  )
}
