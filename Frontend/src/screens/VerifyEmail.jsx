import { useNavigate, useParams } from "react-router-dom";
import mailImg from "/mail.png";
import { Button } from "../components";

const VerifyEmail = () => {
  const navigate = useNavigate();
  const { userType } = useParams();

  return (
    <div className="w-full h-dvh flex flex-col items-center justify-center text-center p-4">
      <h1 className="text-2xl font-bold">Email OTP Verification</h1>
      <img src={mailImg} alt="Verify Email" className="h-24 mx-auto mb-4" />

      <p className="max-w-md text-md font-medium text-slate-700">
        QuickRide now verifies email with a 6-digit OTP sent to your inbox.
        Please log in and use the in-app verification screen to request and enter the OTP.
      </p>

      <div className="mt-6">
        <Button
          title={"Go to Login"}
          fun={() => navigate(userType === "captain" ? "/captain/login" : "/login")}
        />
      </div>
    </div>
  );
};

export default VerifyEmail;
