const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { promisify } = require("util");
const bcryptHash = promisify(bcrypt.hash);
const bcryptCompare = promisify(bcrypt.compare);
const jwt = require("jsonwebtoken");

const adminSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    role: {
      type: String,
      enum: ["admin"],
      default: "admin",
    },
    walletBalance: {
      type: Number,
      default: 0,
      min: 0,
    },
    lifetimeRevenue: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

adminSchema.statics.hashPassword = function (password) {
  return bcryptHash(password, 10);
};

adminSchema.methods.comparePassword = function (password) {
  return bcryptCompare(password, this.password);
};

adminSchema.methods.generateAuthToken = function () {
  return jwt.sign(
    { id: this._id, role: this.role, userType: "admin" },
    process.env.JWT_SECRET,
    { expiresIn: "24h" }
  );
};

module.exports = mongoose.model("Admin", adminSchema);
