import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";

const RESEND_SECONDS = 30;

export default function VerifyEmailStep({ email, onBack, onSuccess, oauthReturnPath }) {
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(RESEND_SECONDS);
  const inputsRef = useRef([]);
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();

  const code = digits.join("");
  const canVerify = code.length === 6 && /^\d+$/.test(code);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setInterval(() => setResendIn((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  const setDigit = (index, value) => {
    const v = value.replace(/\D/g, "").slice(-1);
    setDigits((prev) => {
      const next = [...prev];
      next[index] = v;
      return next;
    });
    if (v && index < 5) inputsRef.current[index + 1]?.focus();
  };

  const onPaste = (e) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!text) return;
    e.preventDefault();
    const next = text.split("");
    while (next.length < 6) next.push("");
    setDigits(next);
    const last = Math.min(text.length, 5);
    inputsRef.current[last]?.focus();
  };

  const verify = async () => {
    if (!canVerify) return;
    setLoading(true);
    setError("");
    try {
      const { token, user } = await api.verifyOtp(email, code);
      loginWithToken(token, user);
      if (onSuccess) {
        onSuccess();
      } else if (oauthReturnPath) {
        navigate(oauthReturnPath);
      } else {
        navigate("/app");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resend = useCallback(async () => {
    if (resendIn > 0) return;
    setError("");
    try {
      await api.sendOtp(email);
      setResendIn(RESEND_SECONDS);
      setDigits(["", "", "", "", "", ""]);
      inputsRef.current[0]?.focus();
    } catch (err) {
      setError(err.message);
    }
  }, [email, resendIn]);

  return (
    <section className="auth-card">
      <button type="button" className="back-btn" onClick={onBack} aria-label="Back">
        ←
      </button>
      <h2>Verify Email</h2>
      <p className="auth-sub">
        Enter the 6-digit code sent to <strong>{email}</strong>
      </p>

      <div className="otp-row" onPaste={onPaste}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              inputsRef.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            maxLength={1}
            className="otp-cell"
            value={d}
            disabled={loading}
            onChange={(e) => setDigit(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[i] && i > 0) {
                inputsRef.current[i - 1]?.focus();
              }
              if (e.key === "Enter" && canVerify) verify();
            }}
          />
        ))}
      </div>

      {error && <p className="error">{error}</p>}

      <button
        type="button"
        className="btn btn-gradient"
        disabled={!canVerify || loading}
        onClick={verify}
      >
        {loading ? "Verifying…" : "Verify"}
      </button>

      <button
        type="button"
        className="link-btn"
        disabled={resendIn > 0}
        onClick={resend}
      >
        {resendIn > 0 ? `Resend code in ${resendIn} s` : "Resend code"}
      </button>
    </section>
  );
}