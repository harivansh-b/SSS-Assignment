import { useState } from "react";
import "./App.css";

const API = "http://localhost:5000";

const STEPS = [
  { id: 1, label: "Identify" },
  { id: 2, label: "Challenge" },
  { id: 3, label: "OTP" },
  { id: 4, label: "Access" },
];

function StepIndicator({ current }) {
  return (
    <div className="steps">
      {STEPS.map((s, i) => {
        const isDone = current > s.id;
        const isActive = current === s.id;
        return (
          <div key={s.id} className="step-item">
            <div className={`step-dot ${isDone ? "done" : isActive ? "active" : ""}`}>
              {isDone ? "✓" : s.id}
            </div>
            <span className={`step-label ${isDone ? "done" : isActive ? "active" : ""}`}>
              {s.label}
            </span>
            {i < STEPS.length - 1 && <div className="step-connector" />}
          </div>
        );
      })}
    </div>
  );
}

export default function App() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState("");
  const [otp, setOtp] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [msgType, setMsgType] = useState("");
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  const setMsg = (text, type = "") => {
    setMessage(text);
    setMsgType(type);
  };

  const hashData = async (data) => {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(data)
    );
    return Array.from(new Uint8Array(buf))
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");
  };

  const post = async (path, body) => {
    setLoading(true);
    try {
      const res = await fetch(`${API}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return await res.json();
    } finally {
      setLoading(false);
    }
  };

  const register = async () => {
    if (!username || !password) { setMsg("Enter username and password", "error"); return; }
    const data = await post("/register", { username, password });
    setMsg(data.message || data.error, data.error ? "error" : "ok");
  };

  const login = async () => {
    if (!username) { setMsg("Enter username", "error"); return; }
    const data = await post("/login", { username });
    if (data.error) { setMsg(data.error, "error"); return; }
    setChallenge(data.challenge);
    setMsg("Challenge received from server", "ok");
    setStep(2);
  };

  const verifyChallenge = async () => {
    if (!challenge) { setMsg("No challenge found", "error"); return; }
    const response = await hashData(password + challenge);
    const data = await post("/verify-challenge", { username, password, response });
    setMsg(data.message || data.error, data.error ? "error" : "ok");
    if (!data.error) setStep(3);
  };

  const verifyOtp = async () => {
    const data = await post("/verify-otp", { username, otp });
    if (data.token) {
      setToken(data.token);
      setMsg("Authentication successful", "ok");
      setStep(4);
    } else {
      setMsg(data.error, "error");
    }
  };

  return (
    <div className="container">
      <div className="card">

        {/* Header */}
        <div className="card-header">
          <h1><span className="header-emoji">🔐</span> <span className="header-title">Secure MFA</span></h1>
          <p>Challenge–Response Authentication</p>
        </div>

        <StepIndicator current={step} />

        <div className="card-body">

          {/* Credentials */}
          {step < 4 && (
            <>
              <input
                placeholder="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="off"
                spellCheck="false"
              />
              <input
                type="password"
                placeholder="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </>
          )}

          {/* STEP 1 */}
          {step === 1 && (
            <div className="btn-group">
              <button className="secondary" onClick={register} disabled={loading}>
                {loading ? "..." : "Register"}
              </button>
              <button onClick={login} disabled={loading}>
                {loading ? "..." : "Login →"}
              </button>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <>
              <div className="challenge-box">
                <p>Server Challenge</p>
                <code>{challenge}</code>
              </div>
              <button onClick={verifyChallenge} disabled={loading}>
                {loading ? "Verifying..." : "Verify Challenge →"}
              </button>
            </>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <>
              <input
                placeholder="Enter OTP from authenticator"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                maxLength={6}
                autoComplete="one-time-code"
              />
              <button onClick={verifyOtp} disabled={loading}>
                {loading ? "Verifying..." : "Verify OTP →"}
              </button>
            </>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="success">
              <h3>✦ Access Granted</h3>
              <div className="token">{token}</div>
            </div>
          )}

          {/* MESSAGE */}
          {message && (
            <p className={`message ${msgType}`}>{message}</p>
          )}

        </div>
      </div>
    </div>
  );
}