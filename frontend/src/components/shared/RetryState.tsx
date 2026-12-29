type Props = {
  message: string
  onRetry: () => void
}

export default function RetryState({ message, onRetry }: Props) {
  return (
    <main className="loading-state" role="alert">
      <p>{message}</p>
      <button type="button" className="button button-primary" onClick={onRetry}>Повторить</button>
    </main>
  )
}
