const asyncHandler = require("express-async-handler");
const captainModel = require("../models/captain.model");
const captainService = require("../services/captain.service");
const { validationResult } = require("express-validator");
const blacklistTokenModel = require("../models/blacklistToken.model");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const hashOtp = (otp) =>
  crypto.createHash("sha256").update(String(otp)).digest("hex");

const createVerificationSessionId = () => crypto.randomUUID();

module.exports.registerCaptain = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { fullname, email, password, phone, vehicle } = req.body;

  const alreadyExists = await captainModel.findOne({ email });

  if (alreadyExists) {
    return res.status(400).json({ message: "Captain already exists" });
  }

  const captain = await captainService.createCaptain(
    fullname.firstname,
    fullname.lastname,
    email,
    password,
    phone,
    vehicle.color,
    vehicle.number,
    vehicle.capacity,
    vehicle.type
  );

  const sessionVerificationId = createVerificationSessionId();
  captain.emailVerificationOtp = {
    codeHash: null,
    sessionId: sessionVerificationId,
    expiresAt: null,
    sentAt: null,
  };
  await captain.save();

  const token = captain.generateAuthToken({
    sessionEmailVerified: false,
    sessionVerificationId,
  });
  res
    .status(201)
    .json({ message: "Captain registered successfully", token, captain });
});

module.exports.verifyEmail = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { otp } = req.body;
  if (!otp) {
    return res.status(400).json({ message: "Verification OTP is required" });
  }

  const captain = await captainModel.findById(req.captain._id);

  if (!captain) {
    return res.status(404).json({ message: "User not found. Please login again and try once more." });
  }

  if (!captain.emailVerificationOtp?.codeHash || !captain.emailVerificationOtp?.expiresAt) {
    return res.status(400).json({ message: "Please request a new verification OTP first." });
  }

  if (
    !req.captain.sessionVerificationId ||
    captain.emailVerificationOtp.sessionId !== req.captain.sessionVerificationId
  ) {
    return res.status(400).json({ message: "This OTP belongs to an older login session. Please request a new OTP." });
  }

  if (captain.emailVerificationOtp.expiresAt.getTime() < Date.now()) {
    return res.status(400).json({ message: "Your verification OTP has expired. Please request a new one." });
  }

  if (hashOtp(otp) !== captain.emailVerificationOtp.codeHash) {
    return res.status(400).json({ message: "Invalid verification OTP" });
  }

  captain.emailVerified = true;
  captain.emailVerificationOtp = {
    codeHash: null,
    sessionId: req.captain.sessionVerificationId,
    expiresAt: null,
    sentAt: null,
  };
  await captain.save();

  const token = captain.generateAuthToken({
    sessionEmailVerified: true,
    sessionVerificationId: req.captain.sessionVerificationId,
  });
  res.cookie("token", token);

  res.status(200).json({
    message: "Email verified successfully",
    token,
    captain: {
      _id: captain._id,
      fullname: captain.fullname,
      email: captain.email,
      phone: captain.phone,
      rides: captain.rides,
      socketId: captain.socketId,
      emailVerified: captain.emailVerified,
      sessionEmailVerified: true,
      vehicle: captain.vehicle,
      walletBalance: captain.walletBalance || 0,
      lifetimeEarnings: captain.lifetimeEarnings || 0,
      status: captain.status,
      accountStatus: captain.accountStatus || "active",
      licenseNumber: captain.licenseNumber || "",
    },
  });
});

module.exports.loginCaptain = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { email, password } = req.body;

  const captain = await captainModel.findOne({ email }).select("+password");
  if (!captain) {
    return res.status(404).json({ message: "Invalid email or password" });
  }

  if (captain.accountStatus && captain.accountStatus !== "active") {
    return res.status(403).json({ message: "Captain account is not active" });
  }

  const isMatch = await captain.comparePassword(password);

  if (!isMatch) {
    return res.status(404).json({ message: "Invalid email or password" });
  }

  const sessionVerificationId = createVerificationSessionId();
  captain.emailVerificationOtp = {
    codeHash: null,
    sessionId: sessionVerificationId,
    expiresAt: null,
    sentAt: null,
  };
  await captain.save();

  const token = captain.generateAuthToken({
    sessionEmailVerified: false,
    sessionVerificationId,
  });
  res.cookie("token", token);
  res.json({
    message: "Logged in successfully",
    token,
    captain: {
      _id: captain._id,
      fullname: captain.fullname,
      email: captain.email,
      phone: captain.phone,
      rides: captain.rides,
      socketId: captain.socketId,
      emailVerified: captain.emailVerified,
      sessionEmailVerified: false,
      vehicle: captain.vehicle,
      walletBalance: captain.walletBalance || 0,
      lifetimeEarnings: captain.lifetimeEarnings || 0,
      status: captain.status,
      accountStatus: captain.accountStatus || "active",
      licenseNumber: captain.licenseNumber || "",
    },
  });
});

module.exports.captainProfile = asyncHandler(async (req, res) => {
  res.status(200).json({ captain: req.captain });
});

module.exports.updateCaptainProfile = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { captainData } = req.body;
  const updatedCaptainData = await captainModel.findOneAndUpdate(
    { email: req.captain.email },
    captainData,
    { new: true }
  );

  res.status(200).json({
    message: "Profile updated successfully",
    user: updatedCaptainData,
  });
});

module.exports.logoutCaptain = asyncHandler(async (req, res) => {
  res.clearCookie("token");
  const token = req.cookies.token || req.headers.token;

  await blacklistTokenModel.create({ token });

  res.status(200).json({ message: "Logged out successfully" });
});

module.exports.resetPassword = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { token, password } = req.body;
  let payload;

  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(400).json({ message: "This password reset link has expired or is no longer valid. Please request a new one to continue" });
    } else {
      return res.status(400).json({ message: "The password reset link is invalid or has already been used. Please request a new one to proceed", error: err });
    }
  }

  const captain = await captainModel.findById(payload.id);
  if (!captain) return res.status(404).json({ message: "User not found. Please check your credentials and try again" });

  captain.password = await captainModel.hashPassword(password);
  await captain.save();

  res.status(200).json({ message: "Your password has been successfully reset. You can now log in with your new credentials" });
});
