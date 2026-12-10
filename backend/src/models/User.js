import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, lowercase: true, trim: true },
    googleId: { type: String },
    name: { type: String },
    picture: { type: String },
    authProvider: {
      type: String,
      enum: ["email", "google"],
      required: true,
    },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
userSchema.index({ googleId: 1 }, { unique: true, partialFilterExpression: { googleId: { $type: "string" } } });

export const User = mongoose.model("User", userSchema);