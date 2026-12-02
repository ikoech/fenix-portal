import { useState } from 'react'
import { ErrorMessage } from './StatusMessages'
import '../css/Login.css'

function Login({ onLogin, error }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  // Handle form submission
  const handleSubmit = (e) => {
    e.preventDefault()
    onLogin(username, password)
  }

  return (
    <section className="login-section">
      <h2>Medlemsinloggning</h2>
      <ErrorMessage>{error}</ErrorMessage>
      <form onSubmit={handleSubmit}>
        <label>
          Användarnamn eller e-post
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </label>
        <label>
          Lösenord
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <button type="submit" className="btn btn-login">Logga in</button>
      </form>
    </section>
  )
}

export default Login