const asyncHandler = require("express-async-handler");
const userModel = require("../models/user.model");
const userService = require("../services/user.service");
const { validationResult } = require("express-validator");
const blacklistTokenModel = require("../models/blacklistToken.model");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const hashOtp = (otp) =>
  crypto.createHash("sha256").update(String(otp)).digest("hex");

const createVerificationSessionId = () => crypto.randomUUID();

module.exports.registerUser = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { fullname, email, password, phone } = req.body;

  const alreadyExists = await userModel.findOne({ email });

  if (alreadyExists) {
    return res.status(400).json({ message: "User already exists" });
  }

  const user = await userService.createUser(
    fullname.firstname,
    fullname.lastname,
    email,
    password,
    phone
  );

  const sessionVerificationId = createVerificationSessionId();
  user.emailVerificationOtp = {
    codeHash: null,
    sessionId: sessionVerificationId,
    expiresAt: null,
    sentAt: null,
  };
  await user.save();

  const token = user.generateAuthToken({
    sessionEmailVerified: false,
    sessionVerificationId,
  });
  res
    .status(201)
    .json({ message: "User registered successfully", token, user });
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

  const user = await userModel.findById(req.user._id);

  if (!user) {
    return res.status(404).json({ message: "User not found. Please login again and try once more." });
  }

  if (!user.emailVerificationOtp?.codeHash || !user.emailVerificationOtp?.expiresAt) {
    return res.status(400).json({ message: "Please request a new verification OTP first." });
  }

  if (
    !req.user.sessionVerificationId ||
    user.emailVerificationOtp.sessionId !== req.user.sessionVerificationId
  ) {
    return res.status(400).json({ message: "This OTP belongs to an older login session. Please request a new OTP." });
  }

  if (user.emailVerificationOtp.expiresAt.getTime() < Date.now()) {
    return res.status(400).json({ message: "Your verification OTP has expired. Please request a new one." });
  }

  if (hashOtp(otp) !== user.emailVerificationOtp.codeHash) {
    return res.status(400).json({ message: "Invalid verification OTP" });
  }

  user.emailVerified = true;
  user.emailVerificationOtp = {
    codeHash: null,
    sessionId: req.user.sessionVerificationId,
    expiresAt: null,
    sentAt: null,
  };
  await user.save();

  const token = user.generateAuthToken({
    sessionEmailVerified: true,
    sessionVerificationId: req.user.sessionVerificationId,
  });
  res.cookie("token", token);

  res.status(200).json({
    message: "Email verified successfully",
    token,
    user: {
      _id: user._id,
      fullname: {
        firstname: user.fullname.firstname,
        lastname: user.fullname.lastname,
      },
      email: user.email,
      phone: user.phone,
      rides: user.rides,
      socketId: user.socketId,
      emailVerified: user.emailVerified,
      sessionEmailVerified: true,
      accountStatus: user.accountStatus || "active",
    },
  });
});

module.exports.loginUser = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { email, password } = req.body;

  const user = await userModel.findOne({ email }).select("+password");
  if (!user) {
    return res.status(404).json({ message: "Invalid email or password" });
  }

  if (user.accountStatus === "suspended") {
    return res.status(403).json({ message: "Your account has been suspended" });
  }

  const isMatch = await user.comparePassword(password);

  if (!isMatch) {
    return res.status(404).json({ message: "Invalid email or password" });
  }

  const sessionVerificationId = createVerificationSessionId();
  user.emailVerificationOtp = {
    codeHash: null,
    sessionId: sessionVerificationId,
    expiresAt: null,
    sentAt: null,
  };
  await user.save();

  const token = user.generateAuthToken({
    sessionEmailVerified: false,
    sessionVerificationId,
  });
  res.cookie("token", token);

  res.json({
    message: "Logged in successfully",
    token,
    user: {
      _id: user._id,
      fullname: {
        firstname: user.fullname.firstname,
        lastname: user.fullname.lastname,
      },
      email: user.email,
      phone: user.phone,
      rides: user.rides,
      socketId: user.socketId,
      emailVerified: user.emailVerified,
      sessionEmailVerified: false,
      accountStatus: user.accountStatus || "active",
    },
  });
});

module.exports.userProfile = asyncHandler(async (req, res) => {
  res.status(200).json({ user: req.user });
});

module.exports.updateUserProfile = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json(errors.array());
  }

  const { fullname,  phone } = req.body;

  const updatedUserData = await userModel.findOneAndUpdate(
    { _id: req.user._id },
    {
      fullname: fullname,
      phone,
    },
    { new: true }
  );

  res
    .status(200)
    .json({ message: "Profile updated successfully", user: updatedUserData });
});

module.exports.logoutUser = asyncHandler(async (req, res) => {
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
      return res.status(400).json({
        message:
          "This password reset link has expired or is no longer valid. Please request a new one to continue",
      });
    } else {
      return res.status(400).json({
        message:
          "The password reset link is invalid or has already been used. Please request a new one to proceed",
        error: err,
      });
    }
  }

  const user = await userModel.findById(payload.id);
  if (!user)
    return res.status(404).json({
      message: "User not found. Please check your credentials and try again",
    });

  user.password = await userModel.hashPassword(password);
  await user.save();

  res.status(200).json({
    message:
      "Your password has been successfully reset. You can now log in with your new credentials",
  });
});
