import { useState } from "react";
import WelcomeStep from "./WelcomeStep";
import VerifyEmailStep from "./VerifyEmailStep";

export default function AuthPanel({ oauthReturnPath, onAuthenticated }) {
  const [step, setStep] = useState("welcome");
  const [email, setEmail] = useState("");

  if (step === "verify") {
    return (
      <VerifyEmailStep
        email={email}
        onBack={() => setStep("welcome")}
        onSuccess={onAuthenticated}
        oauthReturnPath={oauthReturnPath}
      />
    );
  }

  return (
    <WelcomeStep
      oauthReturnPath={oauthReturnPath}
      onOtpSent={(e) => {
        setEmail(e);
        setStep("verify");
      }}
    />
  );
}