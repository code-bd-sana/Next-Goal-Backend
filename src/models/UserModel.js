import mongoose from "mongoose";

const userSchema = mongoose.Schema({
  email: {
    type: String,
    required: [true, "Email is required"],
    unique: true,
  },
  password: String,
  role: {
    type: String,
    default: "user",
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  name: String,
  image: String,
  location: String,

  isPremium: {
    type: Boolean,
    default: false,
  },
  premiumExpireDate: {
    type: Date,
    default: null,
  },
}, { timestamps: true });

const User = mongoose.model("User", userSchema);
export default User;
