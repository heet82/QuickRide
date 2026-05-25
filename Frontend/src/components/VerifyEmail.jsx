/* eslint-disable react/prop-types */
import axios from "axios";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Console from "../utils/console";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import Heading from "./Heading";
import Button from "./Button";
import mailImg from "/mail.png";
import useCooldownTimer from "../hooks/useCooldownTimer";
import { Alert } from "../components";
import { useAlert } from "../hooks/useAlert";

function VerifyEmail({ user, role }) {
    const navigation = useNavigate();
    const [sendingOtp, setSendingOtp] = useState(false);
    const [verifyingOtp, setVerifyingOtp] = useState(false);
    const [otp, setOtp] = useState("");
    const { alert, showAlert, hideAlert } = useAlert();
    const { timeLeft, isActive, startCooldown } = useCooldownTimer(60000, `verify-email-cooldown-${role}`);

    const sendVerificationEmail = async () => {
        try {
            setSendingOtp(true);
            const response = await axios.get(
                `${import.meta.env.VITE_SERVER_URL}/mail/verify-${role}-email`,
                {
                    headers: {
                        token: localStorage.getItem("token"),
                    },
                }
            );
            if (response.status === 200) {
                if (response.data?.deliveryMode === "otp" && response.data?.verificationOtp) {
                    try {
                        if (navigator?.clipboard?.writeText) {
                            await navigator.clipboard.writeText(response.data.verificationOtp);
                        }
                    } catch (clipboardError) {
                        Console.error("Could not copy verification OTP:", clipboardError);
                    }

                    showAlert(
                        'Verification OTP generated',
                        'Email is not configured on the server, so QuickRide generated an OTP for local testing. It has been copied if clipboard access is available.',
                        'success'
                    );
                    startCooldown();
                    setOtp(response.data.verificationOtp);
                    return;
                }

                showAlert('Verification OTP sent successfully!', 'Please check your inbox, copy the 6-digit OTP, and enter it below.', 'success');
                startCooldown();
            }
        } catch (error) {
            showAlert(
                'Some error occured',
                error.response?.data?.message || 'Failed to send verification email',
                'failure'
            );
            Console.error("Error sending verification email:", error);
        } finally {
            setSendingOtp(false);
        }
    };

    const verifyOtp = async () => {
        try {
            setVerifyingOtp(true);
            const response = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/${role}/verify-email`,
                { otp },
                {
                    headers: {
                        token: localStorage.getItem("token"),
                    },
                }
            );

            if (response.status === 200) {
                if (response.data?.token) {
                    localStorage.setItem("token", response.data.token);
                }

                if (response.data?.user || response.data?.captain) {
                    localStorage.setItem(
                        "userData",
                        JSON.stringify({
                            type: role,
                            data: response.data.user || response.data.captain,
                        })
                    );
                }

                showAlert(
                    'Email verified',
                    'Your email OTP check has been completed successfully. Reloading your account now.',
                    'success'
                );
                setTimeout(() => {
                    window.location.reload();
                }, 1200);
            }
        } catch (error) {
            showAlert(
                'Verification failed',
                error.response?.data?.message || 'Failed to verify OTP',
                'failure'
            );
            Console.error("Error verifying OTP:", error);
        } finally {
            setVerifyingOtp(false);
        }
    };

    const getButtonTitle = () => {
        if (isActive) {
            return `Wait ${timeLeft}s`;
        }
        return "Send Verification OTP";
    };
    return (
        <div className="w-full h-dvh flex flex-col text-center p-4 pt-6 gap-24">
            <Alert
                heading={alert.heading}
                text={alert.text}
                isVisible={alert.isVisible}
                onClose={hideAlert}
                type={alert.type}
            />
            <div className="flex gap-3">
                <ArrowLeft
                    strokeWidth={3}
                    className="mt-[5px] cursor-pointer"
                    onClick={() => navigation(-1)}
                />
                <Heading title={"Go Back"} />
            </div>
            <div className="px-2">
                <p className="">Hi{` ${user?.fullname?.firstname}`}</p>
                <h1 className="text-2xl font-bold">Verify Your Email</h1>

                <img src={mailImg} alt="Verify Email" className="h-24 mx-auto mb-4" />
                <span className="inline-block font-semibold bg-green-200 rounded-lg px-4 py-2 my-3">
                    {user.email}
                </span>
                <p className="text-sm mb-6">
                    Send a 6-digit OTP to your email, then enter that code below to verify your account.
                </p>
                <div className="mb-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-left">
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Enter verification OTP
                    </label>
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                            <ShieldCheck size={18} />
                        </div>
                        <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={6}
                            value={otp}
                            onChange={(event) => {
                                setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
                            }}
                            placeholder="6-digit OTP"
                            className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold tracking-[0.35em] text-slate-900 outline-none transition focus:border-emerald-500"
                        />
                    </div>
                </div>
                <Button
                    title={getButtonTitle()}
                    classes={"bg-orange-500"}
                    loading={sendingOtp}
                    loadingMessage={"Sending OTP..."}
                    fun={sendVerificationEmail}
                    disabled={sendingOtp || verifyingOtp || isActive}
                />
                <div className="mt-3">
                    <Button
                        title={"Verify OTP"}
                        classes={"bg-green-600"}
                        loading={verifyingOtp}
                        loadingMessage={"Verifying OTP..."}
                        fun={verifyOtp}
                        disabled={sendingOtp || verifyingOtp || otp.length !== 6}
                    />
                </div>
            </div>
        </div>
    );
};

export default VerifyEmail
