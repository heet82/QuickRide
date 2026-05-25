const asyncHandler = require("express-async-handler");
const { validationResult } = require("express-validator");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const { sendMail, getMailConfigStatus } = require("../services/mail.service");
let { fillTemplate } = require("../templates/mail.template");

const captainModel = require("../models/captain.model");
const userModel = require("../models/user.model");

const isProduction = String(process.env.ENVIRONMENT || "").trim() === "production";
const OTP_EXPIRY_MINUTES = 10;

const generateEmailOtp = () => crypto.randomInt(100000, 1000000).toString();
const hashOtp = (otp) =>
  crypto.createHash("sha256").update(String(otp)).digest("hex");

const getVerificationTarget = async (req) => {
  if (req.userType === "user") {
    return userModel.findById(req.user._id);
  }

  if (req.userType === "captain") {
    return captainModel.findById(req.captain._id);
  }

  return null;
};

module.exports.sendVerificationEmail = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  if (!["user", "captain"].includes(req.userType)) {
    return res.status(400).json({ message: "The email verification link is invalid because of incorrect user type" });
  }

  const user = await getVerificationTarget(req);

  if (!user) {
    return res.status(404).json({ message: "User not found. Please login again and try once more." });
  }

  const otp = generateEmailOtp();
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  const sessionId = req.user?.sessionVerificationId || req.captain?.sessionVerificationId || null;

  user.emailVerificationOtp = {
    codeHash: hashOtp(otp),
    sessionId,
    expiresAt,
    sentAt: new Date(),
  };
  await user.save();

  try {
    const mailStatus = getMailConfigStatus();

    if (!mailStatus.configured && !isProduction) {
      console.warn(`[Mail] Verification OTP fallback in development: ${mailStatus.reason}`);

      return res.status(200).json({
        message: "Email service is not configured, so an OTP was generated for local testing.",
        deliveryMode: "otp",
        verificationOtp: otp,
        user: {
          email: user.email,
          fullname: user.fullname,
        },
      });
    }

    let mailHtml = fillTemplate({
      title: "Verify Your QuickRide Email",
      name: user.fullname.firstname,
      message: "Use the OTP below to verify your QuickRide account and activate email access.",
      otp_code: otp,
      note: `This OTP is valid for <strong>${OTP_EXPIRY_MINUTES} minutes</strong>. If you did not request this verification, you can safely ignore this email.`,
    });

    await sendMail(
      user.email,
      "QuickRide - Email Verification OTP",
      mailHtml
    );

    return res.status(200).json({
      message: "Verification OTP sent successfully",
      user: {
        email: user.email,
        fullname: user.fullname,
      },
    });
  } catch (error) {
    console.error("Error sending verification email:", error);
    return res
      .status(500)
      .json({ message: error.message || "Failed to send verification email" });
  }
});

module.exports.forgotPassword = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { email } = req.body;
  const { userType } = req.params;

  let user = null;
  if (userType === "user") {
    user = await userModel.findOne({ email });
  } else if (userType === "captain") {
    user = await captainModel.findOne({ email });
  }
  if (!user) return res.status(404).json({ message: "User not found. Please check your credentials and try again" });

  const token = jwt.sign(
    { id: user._id, type: "user" },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );

  const resetLink = `${process.env.CLIENT_URL}/${userType}/reset-password?token=${token}`;
  const mailStatus = getMailConfigStatus();

  if (!mailStatus.configured && !isProduction) {
    console.warn(`[Mail] Reset password fallback in development: ${mailStatus.reason}`);

    return res.status(200).json({
      message: "Email service is not configured, so a reset link was generated for local testing.",
      deliveryMode: "link",
      resetLink,
    });
  }

  let mailHtml = fillTemplate({
    title: "Reset Password",
    name: user.fullname.firstname,
    message: "We received a request to reset the password associated with your QuickRide account. If you made this request, please click the button below to proceed.",
    cta_link: resetLink,
    cta_text: "Reset Password",
    note: "If you didn’t request a password reset, you can safely ignore this email. Your current password will remain unchanged. <br/>This verification link is valid for <strong>15 minutes</strong> only.",
  });

  await sendMail(user.email, "QuickRide - Reset Password", mailHtml);

  res.status(200).json({ message: "Reset password email sent successfully" });
});

// Reset Password
module.exports.resetPassword = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json(errors.array());

  const { token, password } = req.body;
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(400).json({ message: "Invalid or expired token" });
  }

  const user = await userModel.findById(payload.id);
  if (!user) return res.status(404).json({ message: "User not found" });

  user.password = await userModel.hashPassword(password);
  await user.save();

  res.status(200).json({ message: "Password reset successfully" });
});
