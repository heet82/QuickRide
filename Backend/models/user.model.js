const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { promisify } = require("util");
const bcryptHash = promisify(bcrypt.hash);
const bcryptCompare = promisify(bcrypt.compare);
const jwt = require("jsonwebtoken");

const userSchema = new mongoose.Schema(
  {
    fullname: {
      firstname: {
        type: String,
        required: true,
        minlength: 3,
      },
      lastname: {
        type: String,
        minlength: 3,
      },
    },
    email: {
      type: String,
      required: true,
      unique: true,
      match: /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    phone: {
      type: String,
      minlength: 10,
      maxlength: 10,
    },
    socketId: {
      type: String,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationOtp: {
      codeHash: {
        type: String,
        default: null,
      },
      sessionId: {
        type: String,
        default: null,
      },
      expiresAt: {
        type: Date,
        default: null,
      },
      sentAt: {
        type: Date,
        default: null,
      },
    },
    accountStatus: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    rides: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Ride",
      },
    ],
  },
  { timestamps: true }
);

userSchema.statics.hashPassword = async function (password) {
  return await bcryptHash(password, 10);
};

userSchema.methods.generateAuthToken = function (options = {}) {
  const { sessionEmailVerified = false, sessionVerificationId = null } = options;

  return jwt.sign(
    {
      id: this._id,
      userType: "user",
      role: this.role,
      sessionEmailVerified,
      sessionVerificationId,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "24h",
    }
  );
};

userSchema.methods.comparePassword = async function (password) {
  return await bcryptCompare(password, this.password);
};

module.exports = mongoose.model("User", userSchema);
